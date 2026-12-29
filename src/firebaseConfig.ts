// ============================================================================
//  FIREBASE SETTINGS FOR ONLINE PLAY  (see FIREBASE_SETUP.md, step 5)
// ============================================================================
// Paste the "firebaseConfig" values from the Firebase console between the { }.
// These values are NOT secret: Firebase protects your data with the security
// rules from firebase-database.rules.json, not by hiding this config.
//
// Leave it as null to use the old PeerJS mode (works on the same Wi-Fi only).
//
// Example:
// export const firebaseConfig = {
//   apiKey: "AIza...",
//   authDomain: "my-chess-analyzer.firebaseapp.com",
//   databaseURL: "https://my-chess-analyzer-default-rtdb.asia-southeast1.firebasedatabase.app",
//   projectId: "my-chess-analyzer",
//   appId: "1:1234567890:web:abcdef",
// };

export const firebaseConfig: FirebaseWebConfig | null = null;

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain?: string;
  databaseURL: string;
  projectId: string;
  appId?: string;
  [key: string]: string | undefined;
}
