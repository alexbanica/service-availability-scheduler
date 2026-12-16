import path from 'path';
import express from 'express';
import type { Pool } from 'mysql2/promise';
import { initDb } from './db';
import { ConfigLoaderService } from './services/ConfigLoaderService';
import { JwtAuthService } from './services/JwtAuthService';
import { PasswordService } from './services/PasswordService';
import { PasswordResetTokenService } from './services/PasswordResetTokenService';
import { PasswordResetTokenRepository } from './repositories/PasswordResetTokenRepository';
import { CaptchaService } from './services/CaptchaService';
import { UserService } from './services/UserService';
import { ReservationService } from './services/ReservationService';
import { WorkspaceService } from './services/WorkspaceService';
import { UserRepository } from './repositories/UserRepository';
import { ReservationRepository } from './repositories/ReservationRepository';
import { ServiceRepository } from './repositories/ServiceRepository';
import { WorkspaceRepository } from './repositories/WorkspaceRepository';
import { WorkspaceUserRepository } from './repositories/WorkspaceUserRepository';
import { WorkspaceInvitationRepository } from './repositories/WorkspaceInvitationRepository';
import { UserRoleRepository } from './repositories/UserRoleRepository';
import { AccountActivationTokenRepository } from './repositories/AccountActivationTokenRepository';
import { EmailJobRepository } from './repositories/EmailJobRepository';
import { AccountDeletionRepository } from './repositories/AccountDeletionRepository';
import { AccountActivationTokenService } from './services/AccountActivationTokenService';
import { EmailTemplateService } from './services/EmailTemplateService';
import { EmailWorkerService } from './services/EmailWorkerService';
import { OneSignalEmailDeliveryService } from './services/OneSignalEmailDeliveryService';
import { TransactionalEmailService } from './services/TransactionalEmailService';
import { AccountDeletionService } from './services/AccountDeletionService';
import { AuthController } from './controllers/AuthController';
import { ServiceController } from './controllers/ServiceController';
import { ReservationController } from './controllers/ReservationController';
import { PageController } from './controllers/PageController';
import { WorkspaceController } from './controllers/WorkspaceController';
import { EmailJobController } from './controllers/EmailJobController';
import { AccountController } from './controllers/AccountController';
import { readRuntimeSecret } from './services/RuntimeSecret';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const CLEANUP_INTERVAL_MS = 60 * 1000;
const DEV_SESSION_SECRET = 'dev-secret-change-me';

const ROOT_DIR = path.join(__dirname, '..');
const APP_CONFIG_PATH = path.join(ROOT_DIR, 'config', 'app.yml');

function isLocalDevelopmentRuntime(): boolean {
  return (
    process.env.NODE_ENV === 'development' ||
    process.env.NODE_ENV === 'test' ||
    process.env.npm_lifecycle_event === 'dev'
  );
}

function resolveSessionSecret(): string {
  const configuredSecret = readRuntimeSecret('SESSION_SECRET');
  if (configuredSecret) {
    return configuredSecret;
  }

  if (isLocalDevelopmentRuntime()) {
    return DEV_SESSION_SECRET;
  }

  throw new Error(
    'SESSION_SECRET is required outside local development. Set a long random JWT signing secret.',
  );
}

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()',
  );
  res.setHeader(
    'Content-Security-Policy',
    [
      'default-src \'self\'',
      'script-src \'self\' \'unsafe-inline\' \'unsafe-eval\' https://accounts.google.com/gsi/client https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/',
      'style-src \'self\' \'unsafe-inline\'',
      'img-src \'self\' data: https://*.googleusercontent.com',
      'connect-src \'self\' https://accounts.google.com https://www.google.com/recaptcha/',
      'frame-src https://accounts.google.com https://www.google.com/recaptcha/',
      'object-src \'none\'',
      'base-uri \'self\'',
      'frame-ancestors \'none\'',
      'form-action \'self\'',
    ].join('; '),
  );
  next();
});

app.use(express.json());

app.use('/public', express.static(path.join(ROOT_DIR, 'public')));
app.use(
  '/vendor/vue',
  express.static(path.join(ROOT_DIR, 'node_modules', 'vue', 'dist'), {
    immutable: true,
    index: false,
    maxAge: '1y',
  }),
);

let db: Pool;

async function start() {
  const sessionSecret = resolveSessionSecret();
  const configLoader = new ConfigLoaderService();
  const config = configLoader.loadConfig(APP_CONFIG_PATH);

  db = await initDb(config.runMigrationsOnStartup);

  const userRepository = new UserRepository(db);
  const reservationRepository = new ReservationRepository(db);
  const serviceRepository = new ServiceRepository(db);
  const workspaceRepository = new WorkspaceRepository(db);
  const workspaceUserRepository = new WorkspaceUserRepository(db);
  const invitationRepository = new WorkspaceInvitationRepository(db);
  const userRoleRepository = new UserRoleRepository(db);
  const passwordResetTokenRepository = new PasswordResetTokenRepository(db);
  const accountActivationTokenRepository = new AccountActivationTokenRepository(
    db,
  );
  const emailJobRepository = new EmailJobRepository(db);
  const accountDeletionRepository = new AccountDeletionRepository(db);

  const userService = new UserService(userRepository, userRoleRepository);
  const reservationService = new ReservationService(
    reservationRepository,
    userService,
    serviceRepository,
    config.expiryWarningMinutes,
    config.autoRefreshSeconds,
  );
  const jwtAuthService = new JwtAuthService(
    sessionSecret,
    config.jwtExpiresInSeconds,
  );
  const passwordService = new PasswordService();
  const captchaService = new CaptchaService();
  const passwordResetTokenService = new PasswordResetTokenService(
    passwordResetTokenRepository,
    config.passwordResetTokenExpiresInSeconds,
  );
  const accountActivationTokenService = new AccountActivationTokenService(
    accountActivationTokenRepository,
    config.passwordResetTokenExpiresInSeconds,
    undefined,
    db,
  );
  const workspaceService = new WorkspaceService(
    db,
    workspaceRepository,
    workspaceUserRepository,
    serviceRepository,
    invitationRepository,
    userRepository,
    userRoleRepository,
    config.workspaceInvitationExpiresInSeconds,
  );
  const emailTemplateService = new EmailTemplateService(config.oneSignal);
  const transactionalEmailService = new TransactionalEmailService(
    emailJobRepository,
    emailTemplateService,
    config.passwordResetTokenExpiresInSeconds,
    config.workspaceInvitationExpiresInSeconds,
  );
  const accountDeletionService = new AccountDeletionService(
    accountDeletionRepository,
    userService,
    db,
  );
  if (config.oneSignal.enabled) {
    const emailWorkerService = new EmailWorkerService(
      emailJobRepository,
      new OneSignalEmailDeliveryService(config.oneSignal),
    );
    emailWorkerService.start();
  }

  setInterval(() => {
    reservationService.cleanupExpired(new Date()).catch((err) => {
      console.error('Failed to cleanup expired reservations', err);
    });
  }, CLEANUP_INTERVAL_MS);

  new PageController(ROOT_DIR).register(app);
  new AuthController(
    userService,
    jwtAuthService,
    passwordService,
    captchaService,
    passwordResetTokenService,
    console,
    accountActivationTokenService,
    console,
    db,
    workspaceService,
    undefined,
    transactionalEmailService,
  ).register(app);
  new AccountController(accountDeletionService).register(app);
  new WorkspaceController(workspaceService, transactionalEmailService).register(
    app,
  );
  new EmailJobController(emailJobRepository, userRoleRepository).register(app);
  new ServiceController(reservationService).register(app);
  new ReservationController(reservationService).register(app);

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start();
