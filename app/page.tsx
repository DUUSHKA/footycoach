import Link from "next/link";
import { Button } from "@/components/ui";

export default function Home() {
  return (
    <main>
      <h1>FootyCoach</h1>
      <Button href="/analyze">Analyse a clip</Button>
      <Link href="/profile">Profile</Link>
    </main>
  );
}
