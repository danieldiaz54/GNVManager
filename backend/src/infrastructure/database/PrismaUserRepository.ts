import { PrismaClient } from '@prisma/client';
import { IUserRepository, UserEntity } from '../../domain/repositories/IUserRepository';

const prisma = new PrismaClient();

export class PrismaUserRepository implements IUserRepository {
  async findByUsername(username: string): Promise<UserEntity | null> {
    const user = await prisma.user.findUnique({
      where: { username },
      include: {
        station: {
          select: { id: true, name: true, stationType: true },
        },
      },
    });
    return user ? (user as UserEntity) : null;
  }
}
