const headers = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "SafaSocial API",
        status: "online",
        stage: "database-feed",
        databaseConfigured: Boolean(env.DB)
      });
    }

    if (url.pathname === "/api/feed" && request.method === "GET") {
      if (!env.DB) {
        return json({ ok: false, error: "Database belum dikonfigurasi." }, 503);
      }

      const rawLimit = Number(url.searchParams.get("limit") || 10);
      const limit = Number.isFinite(rawLimit)
        ? Math.min(20, Math.max(1, Math.floor(rawLimit)))
        : 10;

      try {
        const result = await env.DB.prepare(`
          SELECT
            v.id,
            v.caption,
            v.media_key AS mediaUrl,
            v.thumbnail_key AS thumbnailUrl,
            v.created_at AS createdAt,
            u.username,
            u.display_name AS displayName,
            u.avatar_key AS avatarUrl,
            (SELECT COUNT(*) FROM likes l WHERE l.video_id = v.id) AS likeCount,
            (SELECT COUNT(*) FROM comments c WHERE c.video_id = v.id) AS commentCount
          FROM videos v
          JOIN users u ON u.id = v.user_id
          WHERE v.status = 'ready' AND v.visibility = 'public'
          ORDER BY v.created_at DESC
          LIMIT ?
        `).bind(limit).all();

        return json({
          ok: true,
          items: result.results || [],
          count: (result.results || []).length
        });
      } catch (error) {
        return json({
          ok: false,
          error: "Feed gagal dibaca dari database.",
          detail: error instanceof Error ? error.message : "Unknown database error"
        }, 500);
      }
    }

    return json({ ok: false, error: "Not found" }, 404);
  }
};