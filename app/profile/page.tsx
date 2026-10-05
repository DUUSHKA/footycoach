import { ProfileScreen } from "./ProfileScreen";
import styles from "./profile.module.css";

export default function ProfilePage() {
  return (
    <main className={styles.page}>
      <h1 className={styles.heading}>Profile</h1>
      <ProfileScreen />
    </main>
  );
}
