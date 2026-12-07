import { prisma } from './prismaClient';
import { IUserRepository, UserEntity } from '../../domain/repositories/IUserRepository';

export class PrismaUserRepository implements IUserRepository {
  async findByUsername(username: string): Promise<UserEntity | null> {
    const user = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        fullName: true,
        passwordHash: true,
        role: true,
        stationId: true,
        active: true,
        station: {
          select: { id: true, name: true, stationType: true },
        },
      },
    });
    return user ? (user as UserEntity) : null;
  }
}
