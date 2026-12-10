import {
  getMemberStats,
  getStorageErrorMessage,
} from "../../../lib/bay-space-db";
import { getCurrentMember } from "../../../lib/bay-space-session";
import { parseActivityYear } from "../../../lib/activity-year";

export async function GET(request: Request) {
  try {
    const year = parseActivityYear(new URL(request.url).searchParams.get("year"));
    if (year === null) return Response.json({ message: "Choose an available year." }, { status: 400 });
    const member = await getCurrentMember();

    if (!member) {
      return Response.json({ message: "Not signed in" }, { status: 401 });
    }

    return Response.json({ year, stats: await getMemberStats(member.member, year) });
  } catch (error) {
    const storageMessage = getStorageErrorMessage(error);

    if (storageMessage) {
      console.error(storageMessage);
      return Response.json({ message: storageMessage }, { status: 503 });
    }

    console.error(error);
    return Response.json({ message: "Unable to load stats" }, { status: 500 });
  }
}
