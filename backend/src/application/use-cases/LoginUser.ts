import bcrypt from 'bcrypt';
import { IUserRepository } from '../../domain/repositories/IUserRepository';
import {
  IssuedSessionResult,
  sessionService,
} from '../services/SessionService';

export type LoginResult = IssuedSessionResult;

export class LoginUserUseCase {
  private repository: IUserRepository;

  constructor(repository: IUserRepository) {
    this.repository = repository;
  }

  public async execute(
    username: string,
    passwordPlain: string,
    meta: { userAgent?: string | null; ipAddress?: string | null } = {}
  ): Promise<LoginResult> {
    const user = await this.repository.findByUsername(username);

    if (!user || !user.id || user.active === false) {
      throw new Error('Credenciales inválidas');
    }

    const isValidPassword = await bcrypt.compare(passwordPlain, user.passwordHash);

    if (!isValidPassword) {
      throw new Error('Credenciales inválidas');
    }

    return sessionService.createSession(
      {
        id: user.id,
        username: user.username,
        fullName: user.fullName ?? null,
        role: user.role,
        stationId: user.stationId ?? null,
        station: user.station ?? null,
      },
      meta
    );
  }
}
