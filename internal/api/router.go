package api

import (
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
)

// SetupRouter creates and configures the Gin router.
func SetupRouter(handler *Handler, webRoot string) *gin.Engine {
	r := gin.Default()

	// CORS middleware
	r.Use(func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	})

	// API routes
	v1 := r.Group("/api/v1")
	{
		v1.GET("/apps", handler.ListApps)
		v1.POST("/apps", handler.CreateApp)
		v1.GET("/apps/:app/envs", handler.ListEnvs)
		v1.POST("/apps/:app/envs", handler.CreateEnv)
		v1.GET("/apps/:app/arch", handler.GetArch)
		v1.PUT("/apps/:app/arch", handler.SaveArch)
		v1.GET("/apps/:app/envs/:env", handler.GetDeployEnv)
		v1.PUT("/apps/:app/envs/:env", handler.SaveDeployEnv)
		v1.GET("/pipelines", handler.ListPipelines)
		v1.GET("/graph", handler.GetGraph)
		v1.POST("/plan", handler.GetPlan)
		v1.POST("/apply", handler.PostApply)
		v1.GET("/state", handler.GetState)
		v1.GET("/apps/:app/envs/:env/reconciliation", handler.GetReconciliation)
		v1.GET("/apps/:app/envs/:env/timeline", handler.GetTimeline)
		v1.GET("/apps/:app/envs/:env/metrics", handler.GetMetrics)

		// Change management
		v1.GET("/apps/:app/changes", handler.ListChanges)
		v1.POST("/apps/:app/changes", handler.CreateChange)
		v1.GET("/apps/:app/changes/:id", handler.GetChange)
		v1.PUT("/apps/:app/changes/:id", handler.UpdateChange)
		v1.POST("/apps/:app/changes/:id/submit", handler.SubmitChange)
		v1.POST("/apps/:app/changes/:id/approve", handler.ApproveChange)
		v1.POST("/apps/:app/changes/:id/reject", handler.RejectChange)
		v1.POST("/apps/:app/changes/:id/apply", handler.ApplyChange)
		v1.POST("/apps/:app/changes/:id/verify", handler.VerifyChange)
		v1.POST("/apps/:app/changes/:id/comments", handler.AddComment)
	}

	// Serve static files (Vite build output or dev fallback)
	if webRoot != "" {
		// Try Vite dist/ first, fallback to webRoot
		distDir := filepath.Join(webRoot, "dist")
		if _, err := os.Stat(distDir); err == nil {
			r.Static("/assets", filepath.Join(distDir, "assets"))
			r.StaticFile("/favicon.ico", filepath.Join(distDir, "favicon.ico"))
			r.NoRoute(func(c *gin.Context) {
				c.File(filepath.Join(distDir, "index.html"))
			})
		} else {
			r.StaticFile("/favicon.ico", filepath.Join(webRoot, "favicon.ico"))
			r.NoRoute(func(c *gin.Context) {
				c.File(filepath.Join(webRoot, "index.html"))
			})
		}
	}

	return r
}
