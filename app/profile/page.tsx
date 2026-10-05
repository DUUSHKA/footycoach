import { ProfileForm } from "./ProfileForm";
import { StoragePanel } from "./StoragePanel";
import styles from "./profile.module.css";

export default function ProfilePage() {
  return (
    <main className={styles.page}>
      <h1 className={styles.heading}>Profile</h1>
      <ProfileForm />
      <StoragePanel />
    </main>
  );
}
