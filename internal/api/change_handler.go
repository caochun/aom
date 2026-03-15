package api

import (
	"fmt"
	"net/http"
	"sort"
	"time"

	"github.com/alm/domain"
	"github.com/alm/dsl"
	"github.com/gin-gonic/gin"
)

func generateChangeID() string {
	return fmt.Sprintf("cr-%s-%04d", time.Now().Format("20060102"), time.Now().UnixNano()%10000)
}

// ListChanges returns all change requests for an app, with optional status filter.
func (h *Handler) ListChanges(c *gin.Context) {
	app := c.Param("app")
	statusFilter := c.Query("status")

	changes, err := dsl.ListChangeRequests(h.workspaceRoot, app)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if changes == nil {
		changes = []*domain.ChangeRequest{}
	}

	if statusFilter != "" {
		var filtered []*domain.ChangeRequest
		for _, cr := range changes {
			if string(cr.Status) == statusFilter {
				filtered = append(filtered, cr)
			}
		}
		changes = filtered
	}

	// Sort by UpdatedAt descending
	sort.Slice(changes, func(i, j int) bool {
		return changes[i].UpdatedAt.After(changes[j].UpdatedAt)
	})

	c.JSON(http.StatusOK, changes)
}

// CreateChange request body.
type CreateChangeBody struct {
	Env         string              `json:"env"`
	Target      string              `json:"target"`
	Category    string              `json:"category"`
	Title       string              `json:"title"`
	Rationale   string              `json:"rationale"`
	RequestedBy string              `json:"requestedBy"`
	Changes     []FieldChangeBody   `json:"changes"`
}

type FieldChangeBody struct {
	Path string `json:"path"`
	Old  string `json:"old"`
	New  string `json:"new"`
}

// CreateChange creates a new change request in draft status.
func (h *Handler) CreateChange(c *gin.Context) {
	app := c.Param("app")

	var body CreateChangeBody
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	now := time.Now()
	cr := &domain.ChangeRequest{
		ID:          generateChangeID(),
		App:         app,
		Env:         body.Env,
		Target:      domain.ChangeTarget(body.Target),
		Category:    domain.ChangeCategory(body.Category),
		Status:      domain.ChangeStatusDraft,
		Title:       body.Title,
		Rationale:   body.Rationale,
		RequestedBy: body.RequestedBy,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	for _, fc := range body.Changes {
		cr.Changes = append(cr.Changes, domain.FieldChange{
			Path:     fc.Path,
			OldValue: fc.Old,
			NewValue: fc.New,
		})
	}

	path := dsl.ChangeRequestPath(h.workspaceRoot, app, cr.ID)
	if err := dsl.WriteChangeRequest(path, cr); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, cr)
}

// GetChange returns a single change request.
func (h *Handler) GetChange(c *gin.Context) {
	app := c.Param("app")
	id := c.Param("id")

	path := dsl.ChangeRequestPath(h.workspaceRoot, app, id)
	cr, err := dsl.ParseChangeRequest(path)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "change request not found"})
		return
	}

	c.JSON(http.StatusOK, cr)
}

// UpdateChange updates a draft change request.
func (h *Handler) UpdateChange(c *gin.Context) {
	app := c.Param("app")
	id := c.Param("id")

	path := dsl.ChangeRequestPath(h.workspaceRoot, app, id)
	cr, err := dsl.ParseChangeRequest(path)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "change request not found"})
		return
	}

	if cr.Status != domain.ChangeStatusDraft {
		c.JSON(http.StatusBadRequest, gin.H{"error": "can only update draft change requests"})
		return
	}

	var body CreateChangeBody
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	cr.Title = body.Title
	cr.Rationale = body.Rationale
	cr.Category = domain.ChangeCategory(body.Category)
	cr.UpdatedAt = time.Now()
	cr.Changes = nil
	for _, fc := range body.Changes {
		cr.Changes = append(cr.Changes, domain.FieldChange{
			Path:     fc.Path,
			OldValue: fc.Old,
			NewValue: fc.New,
		})
	}

	if err := dsl.WriteChangeRequest(path, cr); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, cr)
}

// transitionChange is a helper for status transition endpoints.
func (h *Handler) transitionChange(c *gin.Context, targetStatus domain.ChangeStatus) *domain.ChangeRequest {
	app := c.Param("app")
	id := c.Param("id")

	path := dsl.ChangeRequestPath(h.workspaceRoot, app, id)
	cr, err := dsl.ParseChangeRequest(path)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "change request not found"})
		return nil
	}

	if !cr.CanTransitionTo(targetStatus) {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("cannot transition from %s to %s", cr.Status, targetStatus),
		})
		return nil
	}

	cr.Status = targetStatus
	cr.UpdatedAt = time.Now()

	if err := dsl.WriteChangeRequest(path, cr); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return nil
	}

	return cr
}

// SubmitChange transitions draft → submitted.
func (h *Handler) SubmitChange(c *gin.Context) {
	if cr := h.transitionChange(c, domain.ChangeStatusSubmitted); cr != nil {
		c.JSON(http.StatusOK, cr)
	}
}

// TransitionBody carries optional reviewer/comment for approve/reject.
type TransitionBody struct {
	ReviewedBy string `json:"reviewedBy"`
	Comment    string `json:"comment"`
}

// ApproveChange transitions reviewing → approved.
func (h *Handler) ApproveChange(c *gin.Context) {
	var body TransitionBody
	c.ShouldBindJSON(&body)

	cr := h.transitionChange(c, domain.ChangeStatusApproved)
	if cr == nil {
		return
	}

	if body.ReviewedBy != "" {
		cr.ReviewedBy = body.ReviewedBy
	}
	if body.Comment != "" {
		cr.Comments = append(cr.Comments, domain.Comment{
			Author:    body.ReviewedBy,
			Text:      body.Comment,
			CreatedAt: time.Now(),
		})
	}

	path := dsl.ChangeRequestPath(h.workspaceRoot, cr.App, cr.ID)
	dsl.WriteChangeRequest(path, cr)
	c.JSON(http.StatusOK, cr)
}

// RejectChange transitions → rejected.
func (h *Handler) RejectChange(c *gin.Context) {
	var body TransitionBody
	c.ShouldBindJSON(&body)

	cr := h.transitionChange(c, domain.ChangeStatusRejected)
	if cr == nil {
		return
	}

	if body.ReviewedBy != "" {
		cr.ReviewedBy = body.ReviewedBy
	}
	if body.Comment != "" {
		cr.Comments = append(cr.Comments, domain.Comment{
			Author:    body.ReviewedBy,
			Text:      body.Comment,
			CreatedAt: time.Now(),
		})
	}

	path := dsl.ChangeRequestPath(h.workspaceRoot, cr.App, cr.ID)
	dsl.WriteChangeRequest(path, cr)
	c.JSON(http.StatusOK, cr)
}

// ApplyChange transitions approved → applied.
// This is where the actual DSL file modification would happen.
func (h *Handler) ApplyChange(c *gin.Context) {
	if cr := h.transitionChange(c, domain.ChangeStatusApplied); cr != nil {
		c.JSON(http.StatusOK, cr)
	}
}

// VerifyChange transitions applied → verified.
func (h *Handler) VerifyChange(c *gin.Context) {
	if cr := h.transitionChange(c, domain.ChangeStatusVerified); cr != nil {
		c.JSON(http.StatusOK, cr)
	}
}

// AddCommentBody for adding review comments.
type AddCommentBody struct {
	Author string `json:"author"`
	Text   string `json:"text"`
}

// AddComment adds a review comment to a change request.
func (h *Handler) AddComment(c *gin.Context) {
	app := c.Param("app")
	id := c.Param("id")

	var body AddCommentBody
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	path := dsl.ChangeRequestPath(h.workspaceRoot, app, id)
	cr, err := dsl.ParseChangeRequest(path)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "change request not found"})
		return
	}

	cr.Comments = append(cr.Comments, domain.Comment{
		Author:    body.Author,
		Text:      body.Text,
		CreatedAt: time.Now(),
	})
	cr.UpdatedAt = time.Now()

	if err := dsl.WriteChangeRequest(path, cr); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, cr)
}
