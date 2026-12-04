import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { IUserRepository } from '../../domain/repositories/IUserRepository';

export interface LoginResult {
  token: string;
  user: {
    id?: string;
    username: string;
    fullName?: string | null;
    role: string;
    stationId?: string | null;
    stationName?: string | null;
    stationType?: string | null;
  };
}

export class LoginUserUseCase {
  private repository: IUserRepository;

  constructor(repository: IUserRepository) {
    this.repository = repository;
  }

  public async execute(username: string, passwordPlain: string): Promise<LoginResult> {
    const user = await this.repository.findByUsername(username);

    if (!user || user.active === false) {
      throw new Error('Credenciales inválidas');
    }

    const isValidPassword = await bcrypt.compare(passwordPlain, user.passwordHash);

    if (!isValidPassword) {
      throw new Error('Credenciales inválidas');
    }

    const normalizedRole =
      user.role.toUpperCase() === 'ADMIN' ? 'ADMIN' : 'STATION_USER';

    const secret = process.env.JWT_SECRET || 'fallback_secret';
    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: normalizedRole,
        stationId: user.stationId ?? null,
        stationName: user.station?.name ?? null,
        stationType: user.station?.stationType ?? null,
      },
      secret,
      { expiresIn: (process.env.JWT_EXPIRATION || '8h') as jwt.SignOptions['expiresIn'] }
    );

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: normalizedRole,
        stationId: user.stationId ?? null,
        stationName: user.station?.name ?? null,
        stationType: user.station?.stationType ?? null,
      },
    };
  }
}
