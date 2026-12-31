import api from "./api";

export type ServerFeatures = {
  notifications: boolean;
  whatsapp: boolean;
  keepsAccounts: boolean;
  googleLogin: boolean;
  otpLogin: boolean;
  reviewLogin: boolean;
};

const NONE: ServerFeatures = {
  notifications: false,
  whatsapp: false,
  keepsAccounts: false,
  // Not known while offline, so what this build offers is shown.
  googleLogin: true,
  otpLogin: false,
  reviewLogin: false,
};

let known: ServerFeatures | null = null;
let asking: Promise<ServerFeatures> | null = null;

async function ask(): Promise<ServerFeatures> {
  try {
    const { data } = await api.get("/shops/config", { silent: true });
    // The older server has no such field.
    known = {
      notifications: data?.features?.notifications === true,
      whatsapp: data?.features?.whatsapp === true,
      keepsAccounts: data?.features?.keepsAccounts === true,
      googleLogin: data?.features?.googleLogin === true,
      otpLogin: data?.features?.otpLogin !== false,
      reviewLogin: data?.features?.reviewLogin === true,
    };
    return known;
  } catch {
    return NONE;
  } finally {
    asking = null;
  }
}

/**
 * What the server can do. Asked once per start of the app; after a failed
 * request the next call asks again.
 */
export async function getServerFeatures(): Promise<ServerFeatures> {
  if (known) return known;
  if (!asking) asking = ask();
  return asking;
}
