package dsl

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/alm/domain"
	"gopkg.in/yaml.v3"
)

// changeRequestYAML is the on-disk YAML representation.
type changeRequestYAML struct {
	Kind        string            `yaml:"kind"`
	ID          string            `yaml:"id"`
	App         string            `yaml:"app"`
	Env         string            `yaml:"env,omitempty"`
	Target      string            `yaml:"target"`
	Category    string            `yaml:"category"`
	Status      string            `yaml:"status"`
	Title       string            `yaml:"title"`
	Rationale   string            `yaml:"rationale"`
	RequestedBy string            `yaml:"requested_by"`
	ReviewedBy  string            `yaml:"reviewed_by,omitempty"`
	CreatedAt   string            `yaml:"created_at"`
	UpdatedAt   string            `yaml:"updated_at"`
	Changes     []fieldChangeYAML `yaml:"changes"`
	Comments    []commentYAML     `yaml:"comments,omitempty"`
}

type fieldChangeYAML struct {
	Path string `yaml:"path"`
	Old  string `yaml:"old"`
	New  string `yaml:"new"`
}

type commentYAML struct {
	Author    string `yaml:"author"`
	Text      string `yaml:"text"`
	CreatedAt string `yaml:"created_at"`
}

const changeTimeLayout = "2006-01-02T15:04:05Z07:00"

// ParseChangeRequest reads a change request YAML file.
func ParseChangeRequest(path string) (*domain.ChangeRequest, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read change request: %w", err)
	}

	var raw changeRequestYAML
	if err := yaml.Unmarshal(data, &raw); err != nil {
		return nil, fmt.Errorf("parse change request YAML: %w", err)
	}

	if raw.Kind != "ChangeRequest" {
		return nil, fmt.Errorf("expected kind ChangeRequest, got %q", raw.Kind)
	}

	cr := &domain.ChangeRequest{
		ID:          raw.ID,
		App:         raw.App,
		Env:         raw.Env,
		Target:      domain.ChangeTarget(raw.Target),
		Category:    domain.ChangeCategory(raw.Category),
		Status:      domain.ChangeStatus(raw.Status),
		Title:       raw.Title,
		Rationale:   raw.Rationale,
		RequestedBy: raw.RequestedBy,
		ReviewedBy:  raw.ReviewedBy,
	}

	if t, err := time.Parse(changeTimeLayout, raw.CreatedAt); err == nil {
		cr.CreatedAt = t
	}
	if t, err := time.Parse(changeTimeLayout, raw.UpdatedAt); err == nil {
		cr.UpdatedAt = t
	}

	for _, fc := range raw.Changes {
		cr.Changes = append(cr.Changes, domain.FieldChange{
			Path:     fc.Path,
			OldValue: fc.Old,
			NewValue: fc.New,
		})
	}

	for _, c := range raw.Comments {
		comment := domain.Comment{
			Author: c.Author,
			Text:   c.Text,
		}
		if t, err := time.Parse(changeTimeLayout, c.CreatedAt); err == nil {
			comment.CreatedAt = t
		}
		cr.Comments = append(cr.Comments, comment)
	}

	return cr, nil
}

// WriteChangeRequest writes a change request to a YAML file.
// Creates the parent directory if needed.
func WriteChangeRequest(path string, cr *domain.ChangeRequest) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("create change directory: %w", err)
	}

	raw := changeRequestYAML{
		Kind:        "ChangeRequest",
		ID:          cr.ID,
		App:         cr.App,
		Env:         cr.Env,
		Target:      string(cr.Target),
		Category:    string(cr.Category),
		Status:      string(cr.Status),
		Title:       cr.Title,
		Rationale:   cr.Rationale,
		RequestedBy: cr.RequestedBy,
		ReviewedBy:  cr.ReviewedBy,
		CreatedAt:   cr.CreatedAt.Format(changeTimeLayout),
		UpdatedAt:   cr.UpdatedAt.Format(changeTimeLayout),
	}

	for _, fc := range cr.Changes {
		raw.Changes = append(raw.Changes, fieldChangeYAML{
			Path: fc.Path,
			Old:  fc.OldValue,
			New:  fc.NewValue,
		})
	}

	for _, c := range cr.Comments {
		raw.Comments = append(raw.Comments, commentYAML{
			Author:    c.Author,
			Text:      c.Text,
			CreatedAt: c.CreatedAt.Format(changeTimeLayout),
		})
	}

	data, err := yaml.Marshal(&raw)
	if err != nil {
		return fmt.Errorf("marshal change request: %w", err)
	}

	return os.WriteFile(path, data, 0o644)
}

// ListChangeRequests scans the .alm-changes directory and returns all change requests.
func ListChangeRequests(workspaceRoot, app string) ([]*domain.ChangeRequest, error) {
	dir := filepath.Join(workspaceRoot, app, ".alm-changes")
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("list changes: %w", err)
	}

	var results []*domain.ChangeRequest
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".yaml") {
			continue
		}
		cr, err := ParseChangeRequest(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		results = append(results, cr)
	}

	return results, nil
}

// ChangeRequestPath returns the file path for a change request.
func ChangeRequestPath(workspaceRoot, app, id string) string {
	return filepath.Join(workspaceRoot, app, ".alm-changes", id+".yaml")
}
