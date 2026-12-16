import fs from 'node:fs';
import yaml from 'js-yaml';
import { readRuntimeSecret } from './RuntimeSecret';

export type AppConfig = {
  expiryWarningMinutes: number;
  autoRefreshSeconds: number;
  jwtExpiresInSeconds: number;
  passwordResetTokenExpiresInSeconds: number;
  workspaceInvitationExpiresInSeconds: number;
  runMigrationsOnStartup: boolean;
  oneSignal: OneSignalConfig;
  oneSignalAppId: string;
  oneSignalRestApiKey: string;
  appPublicBaseUrl: string;
  oneSignalTemplatePasswordResetId: string;
  oneSignalTemplateAccountActivationId: string;
  oneSignalTemplateWorkspaceInvitationId: string;
};

export type OneSignalConfig = {
  enabled: boolean;
  appId: string;
  restApiKey: string;
  publicAppBaseUrl: string;
  templateIds: {
    passwordReset: string;
    accountActivation: string;
    workspaceInvitation: string;
  };
  emailFromName?: string;
  emailFromAddress?: string;
  emailReplyToAddress?: string;
};

export class ConfigLoaderService {
  loadConfig(appConfigPath: string): AppConfig {
    const appConfig = this.loadYaml(appConfigPath);
    const expiryWarningMinutes = Number(appConfig.expiry_warning_minutes ?? 5);
    const autoRefreshSeconds = Number(appConfig.auto_refresh_seconds ?? 60);
    const jwtExpiresInSeconds = this.resolveJwtExpiresInSeconds(appConfig);
    const passwordResetTokenExpiresInSeconds =
      this.resolvePasswordResetTokenExpiresInSeconds(appConfig);
    const workspaceInvitationExpiresInSeconds =
      this.resolveWorkspaceInvitationExpiresInSeconds(appConfig);
    const runMigrationsOnStartup =
      this.resolveRunMigrationsOnStartup(appConfig);
    const oneSignal = this.resolveOneSignalConfig();

    return {
      expiryWarningMinutes,
      autoRefreshSeconds,
      jwtExpiresInSeconds,
      passwordResetTokenExpiresInSeconds,
      workspaceInvitationExpiresInSeconds,
      runMigrationsOnStartup,
      oneSignal,
      oneSignalAppId: oneSignal.appId,
      oneSignalRestApiKey: oneSignal.restApiKey,
      appPublicBaseUrl: oneSignal.publicAppBaseUrl,
      oneSignalTemplatePasswordResetId: oneSignal.templateIds.passwordReset,
      oneSignalTemplateAccountActivationId:
        oneSignal.templateIds.accountActivation,
      oneSignalTemplateWorkspaceInvitationId:
        oneSignal.templateIds.workspaceInvitation,
    };
  }

  private resolveOneSignalConfig(): OneSignalConfig {
    const appId = process.env.ONESIGNAL_APP_ID?.trim() || '';
    if (!appId) {
      return {
        enabled: false,
        appId: '',
        restApiKey: '',
        publicAppBaseUrl: this.resolveDisabledPublicAppBaseUrl(),
        templateIds: {
          passwordReset: '',
          accountActivation: '',
          workspaceInvitation: '',
        },
        emailFromName: undefined,
        emailFromAddress: undefined,
        emailReplyToAddress: undefined,
      };
    }

    const restApiKey = this.requiredSecret('ONESIGNAL_REST_API_KEY');
    const publicAppBaseUrl = this.resolvePublicAppBaseUrl(
      this.requiredEnv('APP_PUBLIC_BASE_URL'),
    );
    const passwordReset = this.requiredEnv(
      'ONESIGNAL_TEMPLATE_PASSWORD_RESET_ID',
    );
    const accountActivation = this.requiredEnv(
      'ONESIGNAL_TEMPLATE_ACCOUNT_ACTIVATION_ID',
    );
    const workspaceInvitation = this.requiredEnv(
      'ONESIGNAL_TEMPLATE_WORKSPACE_INVITATION_ID',
    );

    const optional = (name: string): string | undefined => {
      const value = process.env[name]?.trim();
      return value || undefined;
    };

    return {
      enabled: true,
      appId,
      restApiKey,
      publicAppBaseUrl,
      templateIds: {
        passwordReset,
        accountActivation,
        workspaceInvitation,
      },
      emailFromName: optional('ONESIGNAL_EMAIL_FROM_NAME'),
      emailFromAddress: optional('ONESIGNAL_EMAIL_FROM_ADDRESS'),
      emailReplyToAddress: optional('ONESIGNAL_EMAIL_REPLY_TO_ADDRESS'),
    };
  }

  private requiredSecret(name: string): string {
    const value = readRuntimeSecret(name);
    if (!value) {
      throw new Error(`${name} is required for OneSignal email delivery`);
    }
    return value;
  }

  private requiredEnv(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
      throw new Error(`${name} is required for OneSignal email delivery`);
    }
    return value;
  }

  private resolveDisabledPublicAppBaseUrl(): string {
    const configuredValue = process.env.APP_PUBLIC_BASE_URL?.trim();
    if (configuredValue) {
      return this.resolvePublicAppBaseUrl(configuredValue);
    }
    const port = process.env.PORT?.trim() || '3000';
    return `http://localhost:${port}`;
  }

  private resolvePublicAppBaseUrl(rawValue: string): string {
    let parsed: URL;
    try {
      parsed = new URL(rawValue);
    } catch {
      throw new Error('APP_PUBLIC_BASE_URL must be a valid absolute URL');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('APP_PUBLIC_BASE_URL must use http or https');
    }
    if (parsed.search || parsed.hash) {
      throw new Error(
        'APP_PUBLIC_BASE_URL must not include query strings or fragments',
      );
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  }

  private resolveRunMigrationsOnStartup(
    appConfig: Record<string, unknown>,
  ): boolean {
    const rawEnvValue = process.env.RUN_MIGRATIONS_ON_STARTUP;
    if (rawEnvValue !== undefined) {
      const envValue = rawEnvValue.trim().toLowerCase();
      if (envValue === 'true') {
        return true;
      }
      if (envValue === 'false') {
        return false;
      }
      throw new Error(
        `Invalid RUN_MIGRATIONS_ON_STARTUP value: ${rawEnvValue}`,
      );
    }

    const rawFileValue = appConfig.run_migrations_on_startup;
    if (rawFileValue === undefined) {
      return true;
    }

    if (typeof rawFileValue === 'boolean') {
      return rawFileValue;
    }

    const fileValue = String(rawFileValue).trim().toLowerCase();
    if (fileValue === 'true') {
      return true;
    }
    if (fileValue === 'false') {
      return false;
    }

    throw new Error(
      `Invalid run_migrations_on_startup value: ${String(rawFileValue)}`,
    );
  }

  private resolveJwtExpiresInSeconds(
    appConfig: Record<string, unknown>,
  ): number {
    const envValue = process.env.JWT_EXPIRES_IN_SECONDS;
    if (envValue !== undefined) {
      const envJwtExpiry = Number(envValue);
      if (!Number.isFinite(envJwtExpiry) || envJwtExpiry <= 0) {
        throw new Error(`Invalid JWT_EXPIRES_IN_SECONDS value: ${envValue}`);
      }
      return envJwtExpiry;
    }

    const rawFileValue = appConfig.jwt_expires_in_seconds;
    if (rawFileValue === undefined) {
      return 3600;
    }

    const fileJwtExpiry = Number(rawFileValue);
    if (!Number.isFinite(fileJwtExpiry) || fileJwtExpiry <= 0) {
      throw new Error(
        `Invalid jwt_expires_in_seconds value: ${String(rawFileValue)}`,
      );
    }
    return fileJwtExpiry;
  }

  private resolvePasswordResetTokenExpiresInSeconds(
    appConfig: Record<string, unknown>,
  ): number {
    const envValue = process.env.PASSWORD_RESET_TOKEN_EXPIRES_IN_SECONDS;
    if (envValue !== undefined) {
      const envValueAsNumber = Number(envValue);
      if (!Number.isFinite(envValueAsNumber) || envValueAsNumber <= 0) {
        throw new Error(
          `Invalid PASSWORD_RESET_TOKEN_EXPIRES_IN_SECONDS value: ${envValue}`,
        );
      }
      return envValueAsNumber;
    }

    const rawFileValue = appConfig.password_reset_token_expires_in_seconds;
    if (rawFileValue === undefined) {
      return 3600;
    }

    const fileValue = Number(rawFileValue);
    if (!Number.isFinite(fileValue) || fileValue <= 0) {
      throw new Error(
        `Invalid password_reset_token_expires_in_seconds value: ${String(
          rawFileValue,
        )}`,
      );
    }
    return fileValue;
  }

  private resolveWorkspaceInvitationExpiresInSeconds(
    appConfig: Record<string, unknown>,
  ): number {
    const envValue = process.env.WORKSPACE_INVITATION_EXPIRES_IN_SECONDS;
    if (envValue !== undefined) {
      const envValueAsNumber = Number(envValue);
      if (!Number.isFinite(envValueAsNumber) || envValueAsNumber <= 0) {
        throw new Error(
          `Invalid WORKSPACE_INVITATION_EXPIRES_IN_SECONDS value: ${envValue}`,
        );
      }
      return envValueAsNumber;
    }

    const rawFileValue = appConfig.workspace_invitation_expires_in_seconds;
    if (rawFileValue === undefined) {
      return 86400;
    }

    const fileValue = Number(rawFileValue);
    if (!Number.isFinite(fileValue) || fileValue <= 0) {
      throw new Error(
        `Invalid workspace_invitation_expires_in_seconds value: ${String(
          rawFileValue,
        )}`,
      );
    }
    return fileValue;
  }

  private loadYaml(configPath: string): Record<string, unknown> {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = yaml.load(raw) as Record<string, unknown>;
    return parsed || {};
  }
}
