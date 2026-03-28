import { Role } from '../enums/role.enum';

export interface JwtUser {
  sub: string;
  email: string;
  role: Role;
}

