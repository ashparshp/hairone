import { Platform } from "react-native";

const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;

/** Google sign-in needs the installed Android app and a client ID. */
export const canUseGoogle = Platform.OS === "android" && Boolean(CLIENT_ID);

// Loaded when needed: the browser and Expo Go do not have the native part.
const load = () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const google = require("@react-native-google-signin/google-signin");
  google.GoogleSignin.configure({ webClientId: CLIENT_ID });
  return google.GoogleSignin;
};

/** Lets the person choose a Google account. Null when they close the list. */
export async function askGoogle(): Promise<string | null> {
  const google = load();
  await google.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await google.signIn();
  if (result.type !== "success") return null;
  if (!result.data.idToken) throw new Error("Google sent no token");
  return result.data.idToken;
}

/** So that the next login asks again which account to use. */
export async function forgetGoogle(): Promise<void> {
  if (!canUseGoogle) return;
  try {
    await load().signOut();
  } catch {
    // Nobody was signed in.
  }
}
