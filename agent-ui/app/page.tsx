import { redirect } from "next/navigation";
import { v4 as uuidv4 } from "uuid";

export default function HomePage() {
  redirect(`/chat/${uuidv4()}`);
}
