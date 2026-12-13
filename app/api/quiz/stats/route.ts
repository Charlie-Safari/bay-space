import { getCurrentMember } from "../../../../lib/bay-space-session";
import { getKnowledgeHistory } from "../../../../lib/bay-space-quizzes";

export async function GET() {
  try {
    const member = await getCurrentMember();
    if (!member) return Response.json({ message: "Sign in to see your quiz history." }, { status: 401 });
    return Response.json(await getKnowledgeHistory(member.member), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Quiz Stats is unavailable. Please try again shortly." }, { status: 503 });
  }
}
