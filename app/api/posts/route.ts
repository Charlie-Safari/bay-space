import {
  createPost,
  getStorageErrorMessage,
  getStorageErrorStatus,
  listPosts,
} from "../../../lib/bay-space-db";
import {
  dailyFoodCategories,
  defaultDailyFoodCategory,
} from "../../../lib/daily-food-categories";
import { isPostScope, matchesPostScope } from "../../../lib/post-era";
import { getCurrentMember } from "../../../lib/bay-space-session";
import { BayPostCategory } from "../../../lib/bay-space-types";
import {
  canReadCategory,
  canPostCategory,
  canUseAnonymousPosting,
  canUseIncognitoPosting,
  canAccessCrypti,
} from "../../../lib/bay-space-roles";

const categories: BayPostCategory[] = [
  "top-story",
  "daily-food",
  "theory",
  "library-submission",
];

function isPostCategory(value: string): value is BayPostCategory {
  return categories.includes(value as BayPostCategory);
}

function postsErrorResponse(error: unknown, fallbackMessage: string) {
  const storageMessage = getStorageErrorMessage(error);
  const storageStatus = getStorageErrorStatus(error);

  if (storageMessage) {
    console.error(storageMessage);
    return Response.json(
      { message: storageMessage },
      { status: storageStatus ?? 503 },
    );
  }

  console.error(error);
  return Response.json({ message: fallbackMessage }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") ?? undefined;
    const scope = searchParams.get("scope") ?? "all";
    const member = await getCurrentMember();
    const hasCryptiAccess = Boolean(member && canAccessCrypti(member));

    if (category && !isPostCategory(category)) {
      return Response.json({ message: "Invalid category" }, { status: 400 });
    }

    if (!isPostScope(scope)) {
      return Response.json({ message: "Invalid post scope" }, { status: 400 });
    }

    const posts = await listPosts(category, {
      includeCommentCounts: searchParams.get("include") === "engagement",
    });
    const now = new Date();
    const visiblePosts = posts.filter(
      (post) =>
        canReadCategory(member, post.category) &&
        (hasCryptiAccess || post.meta?.cryptiPost !== "true") &&
        matchesPostScope(post, scope, now),
    );

    return Response.json({ posts: visiblePosts });
  } catch (error) {
    return postsErrorResponse(error, "Unable to load posts");
  }
}

export async function POST(request: Request) {
  try {
    const member = await getCurrentMember();

    if (!member) {
      return Response.json({ message: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    if (!body.category || !isPostCategory(body.category)) {
      return Response.json({ message: "Invalid category" }, { status: 400 });
    }

    if (!canPostCategory(member, body.category)) {
      return Response.json({ message: "Forbidden" }, { status: 403 });
    }

    const meta =
      body.meta && typeof body.meta === "object" && !Array.isArray(body.meta)
        ? { ...body.meta }
        : {};

    delete meta.accountMarker;
    delete meta._guestDeleteHash;

    if (body.category === "daily-food") {
      const submittedCategory =
        typeof meta?.dailyFoodCategory === "string"
          ? meta.dailyFoodCategory.trim()
          : "";
      const dailyFoodCategory = dailyFoodCategories.includes(submittedCategory)
        ? submittedCategory
        : defaultDailyFoodCategory;

      meta.dailyFoodCategory = dailyFoodCategory;
    }

    if (meta?.cryptiPost === "true" && !canAccessCrypti(member)) {
      return Response.json({ message: "Forbidden" }, { status: 403 });
    }

    const post = await createPost(
      {
        category: body.category,
        title: String(body.title ?? "").slice(0, 140),
        body: String(body.body ?? ""),
        anonymous: Boolean(body.anonymous) && canUseAnonymousPosting(member),
        incognito: Boolean(body.incognito) && canUseIncognitoPosting(member),
        author: member.member,
        shelfLabel: body.shelfLabel ? String(body.shelfLabel) : undefined,
        shelfCode: body.shelfCode ? String(body.shelfCode) : undefined,
        meta,
      },
      member,
    );

    return Response.json({ post }, { status: 201 });
  } catch (error) {
    return postsErrorResponse(error, "Unable to save post");
  }
}
