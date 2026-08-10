import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCw9dzPplC7WeNah_IcbQjHKBAIcWklRzE",
  authDomain: "hackathon-f160f.firebaseapp.com",
  projectId: "hackathon-f160f",
  storageBucket: "hackathon-f160f.firebasestorage.app",
  messagingSenderId: "495241590412",
  appId: "1:495241590412:web:082643e2a5f918b628ada9",
  measurementId: "G-JFYNSDQWYN",
};
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const EMAIL_DOMAIN = "skillwill.app";
export const ADMIN_USER = "ratichakhunashvili";
export const ADMIN_EMAIL = `${ADMIN_USER}@${EMAIL_DOMAIN}`;
