export type Env = {
  DB: D1Database;
  IMAGES?: R2Bucket;
  HASH_TEST?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
};

export type Auth = {
  id: number;
  username: string;
  displayName: string;
  roleId: number;
  mustChange: boolean;
  perms: Set<string>;
};

export type Customer = {
  id: number;
  email: string;
  name: string;
  points_balance: number;
};

export type AppEnv = {
  Bindings: Env;
  Variables: {
    auth: Auth;
    customer?: Customer | null;
  };
};