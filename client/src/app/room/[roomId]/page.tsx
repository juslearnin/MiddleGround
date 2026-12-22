import { redirect } from "next/navigation";

export default function LegacyRoomRedirectPage() {
  redirect("/workspace");
}
