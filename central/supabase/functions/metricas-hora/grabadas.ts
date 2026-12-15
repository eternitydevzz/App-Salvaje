// Respuesta grabada de Zernio para GET /v1/analytics: copia de app/src/integraciones/zernio/grabadas/analiticas.json
// (la Edge Function no puede importar fuera de supabase/functions). Se usa en las pruebas y con MCLIPS_SIMULAR=1.
export const analiticasGrabadas = {
  "_origen": "Construida a partir de la documentación de Zernio (docs_search, 8 dic 2026). NO es una respuesta real. Forma de GET /v1/analytics (overview + posts[].analytics). Instagram ofrece impressions, reach, likes, comments, shares, saves y views según la tabla de métricas; la documentación NO menciona retención para Instagram.",
  "status": 200,
  "cuerpo": {
    "overview": { "totalPosts": 1, "publishedPosts": 1, "scheduledPosts": 0, "lastSync": "2026-12-08T20:30:00Z" },
    "posts": [
      {
        "_id": "65f1c0a9e2b5af0012ab34cd",
        "latePostId": "65f1c0a9e2b5af0012ab34ab",
        "content": "Texto del Trial Reel de prueba",
        "publishedAt": "2026-12-08T18:00:05Z",
        "platform": "instagram",
        "platformPostUrl": "https://www.instagram.com/reel/ABC123xyz/",
        "analytics": {
          "impressions": 15420,
          "reach": 12000,
          "likes": 342,
          "comments": 28,
          "shares": 12,
          "saves": 45,
          "views": 14800,
          "lastUpdated": "2026-12-08T20:30:00Z"
        }
      }
    ],
    "pagination": { "page": 1, "limit": 50, "total": 1, "pages": 1 }
  }
};
