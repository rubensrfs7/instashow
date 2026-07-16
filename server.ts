import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

let instagramConfig = {
  accessToken: process.env.INSTAGRAM_ACCESS_TOKEN || "",
  userId: process.env.INSTAGRAM_USER_ID || ""
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Check if config is set and fetch profile info
  app.get("/api/instagram/status", async (req, res) => {
    const { accessToken, userId } = instagramConfig;
    if (!accessToken || !userId) {
      return res.json({ configured: false });
    }

    try {
      const response = await axios.get(`https://graph.facebook.com/v20.0/${userId}?fields=username,profile_picture_url&access_token=${accessToken}`);
      res.json({ 
        configured: true,
        username: response.data.username,
        profilePictureUrl: response.data.profile_picture_url
      });
    } catch (error) {
      res.json({ 
        configured: true, 
        userId: `${userId.substring(0, 4)}***`,
        error: "Não foi possível carregar dados do perfil."
      });
    }
  });

  // Securely save config to backend memory
  app.post("/api/instagram/config", async (req, res) => {
    const { accessToken, userId } = req.body;
    if (!accessToken || !userId) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    
    // Validate credentials by fetching basic profile info
    try {
      await axios.get(`https://graph.facebook.com/v20.0/${userId}?fields=id&access_token=${accessToken}`);
      
      instagramConfig.accessToken = accessToken;
      instagramConfig.userId = userId;
      res.json({ success: true });
    } catch (error: any) {
      console.error("Validation error:", error.response?.data?.error || error.message);
      res.status(401).json({ error: "Credenciais inválidas. Verifique o ID e o Token." });
    }
  });

  // Logout / Clear config
  app.post("/api/instagram/logout", (req, res) => {
    instagramConfig.accessToken = "";
    instagramConfig.userId = "";
    res.json({ success: true });
  });

  app.get("/api/instagram/media", async (req, res) => {
    const { accessToken, userId } = instagramConfig;

    if (!accessToken || !userId) {
      console.log("Instagram credentials missing. accessToken:", accessToken, "userId:", userId);
      return res.status(400).json({ 
        error: "Credenciais do Instagram não configuradas. Por favor, acesse o painel de configuração." 
      });
    }

    try {
      // 1. Try to fetch Mentions (Tags via @mentions)
      // The "mentions" edge is available for Business accounts.
      const mentionsUrl = `https://graph.facebook.com/v20.0/${userId}/mentioned_media?fields=media_url,media_type,timestamp,username&access_token=${accessToken}`;
      
      // 2. Fetch Feed as fallback
      const feedUrl = `https://graph.facebook.com/v20.0/me/media?fields=id,media_url,media_type,timestamp,username&access_token=${accessToken}`;

      // 3. Fetch Stories
      const storiesUrl = `https://graph.facebook.com/v20.0/${userId}/stories?fields=id,media_url,media_type,timestamp,username&access_token=${accessToken}`;

      // 4. Fetch Tags (media where the user is tagged)
      const tagsUrl = `https://graph.facebook.com/v20.0/${userId}/tags?fields=id,media_url,media_type,timestamp,username&access_token=${accessToken}`;

      const [mentionsRes, feedRes, storiesRes, tagsRes] = await Promise.allSettled([
        axios.get(mentionsUrl),
        axios.get(feedUrl),
        axios.get(storiesUrl),
        axios.get(tagsUrl)
      ]);

      let media: any[] = [];

      if (mentionsRes.status === "fulfilled") {
        const mentionsData = (mentionsRes.value.data.data || []).map((m: any) => ({ ...m, source: "mention" }));
        media = [...media, ...mentionsData];
      } else {
        console.error("Mentions API error:", mentionsRes.reason.response?.data || mentionsRes.reason.message);
      }

      if (feedRes.status === "fulfilled") {
        const feedData = (feedRes.value.data.data || []).map((m: any) => ({ ...m, source: "feed" }));
        media = [...media, ...feedData];
      } else {
        console.error("Feed API error:", feedRes.reason.response?.data || feedRes.reason.message);
      }

      if (storiesRes.status === "fulfilled") {
        const storiesData = (storiesRes.value.data.data || []).map((m: any) => ({ ...m, source: "story" }));
        media = [...media, ...storiesData];
      } else {
        console.error("Stories API error:", storiesRes.reason.response?.data || storiesRes.reason.message);
      }

      if (tagsRes.status === "fulfilled") {
        const tagsData = (tagsRes.value.data.data || []).map((m: any) => ({ ...m, source: "tag" }));
        media = [...media, ...tagsData];
      } else {
        console.error("Tags API error:", tagsRes.reason.response?.data || tagsRes.reason.message);
      }

      // Filter for images, carousels, and videos (to fully support Stories and video posts)
      const filteredMedia = media.filter(m => m.media_type === "IMAGE" || m.media_type === "CAROUSEL_ALBUM" || m.media_type === "VIDEO");

      // Sort by timestamp descending
      filteredMedia.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      res.json(filteredMedia);
    } catch (error: any) {
      const errorResponse = error.response?.data?.error;
      const errorMessage = errorResponse?.message || "Erro desconhecido ao acessar API do Instagram.";
      const errorType = errorResponse?.type;
      
      console.error("Instagram API error:", errorMessage, errorType);
      res.status(500).json({ error: errorMessage, type: errorType });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
