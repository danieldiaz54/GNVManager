export interface UserStationRef {
  id: string;
  name: string;
  stationType: string;
}

export interface UserEntity {
  id?: string;
  username: string;
  fullName?: string | null;
  passwordHash: string;
  role: string;
  stationId?: string | null;
  active?: boolean;
  station?: UserStationRef | null;
  createdAt?: Date;
}

export interface IUserRepository {
  findByUsername(username: string): Promise<UserEntity | null>;
}
