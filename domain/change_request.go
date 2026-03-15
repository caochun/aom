package domain

import "time"

// ChangeStatus represents the lifecycle state of a change request.
type ChangeStatus string

const (
	ChangeStatusDraft     ChangeStatus = "draft"
	ChangeStatusSubmitted ChangeStatus = "submitted"
	ChangeStatusReviewing ChangeStatus = "reviewing"
	ChangeStatusApproved  ChangeStatus = "approved"
	ChangeStatusRejected  ChangeStatus = "rejected"
	ChangeStatusApplied   ChangeStatus = "applied"
	ChangeStatusVerified  ChangeStatus = "verified"
)

// ChangeCategory classifies the type of DSL change.
type ChangeCategory string

const (
	ChangeCatResourceAllocation ChangeCategory = "resource_allocation"
	ChangeCatInfraBinding       ChangeCategory = "infra_binding"
	ChangeCatEnvPlanning        ChangeCategory = "env_planning"
	ChangeCatVersionUpdate      ChangeCategory = "version_update"
	ChangeCatScalingPolicy      ChangeCategory = "scaling_policy"
	ChangeCatNetworkPolicy      ChangeCategory = "network_policy"
)

// ChangeTarget identifies which DSL layer is being modified.
type ChangeTarget string

const (
	ChangeTargetArch   ChangeTarget = "app-architecture"
	ChangeTargetDeploy ChangeTarget = "deployment-env"
)

// ChangeRequest represents a proposed modification to a DSL configuration file.
type ChangeRequest struct {
	ID          string         `yaml:"id"            json:"id"`
	App         string         `yaml:"app"           json:"app"`
	Env         string         `yaml:"env,omitempty" json:"env,omitempty"`
	Target      ChangeTarget   `yaml:"target"        json:"target"`
	Category    ChangeCategory `yaml:"category"      json:"category"`
	Status      ChangeStatus   `yaml:"status"        json:"status"`
	Title       string         `yaml:"title"         json:"title"`
	Rationale   string         `yaml:"rationale"     json:"rationale"`
	RequestedBy string         `yaml:"requested_by"  json:"requestedBy"`
	ReviewedBy  string         `yaml:"reviewed_by,omitempty" json:"reviewedBy,omitempty"`
	CreatedAt   time.Time      `yaml:"created_at"    json:"createdAt"`
	UpdatedAt   time.Time      `yaml:"updated_at"    json:"updatedAt"`
	Changes     []FieldChange  `yaml:"changes"       json:"changes"`
	Comments    []Comment      `yaml:"comments,omitempty" json:"comments,omitempty"`
}

// FieldChange describes a single field modification within a DSL file.
type FieldChange struct {
	Path     string `yaml:"path"  json:"path"`
	OldValue string `yaml:"old"   json:"old"`
	NewValue string `yaml:"new"   json:"new"`
}

// Comment is a review comment on a change request.
type Comment struct {
	Author    string    `yaml:"author"     json:"author"`
	Text      string    `yaml:"text"       json:"text"`
	CreatedAt time.Time `yaml:"created_at" json:"createdAt"`
}

// ValidTransitions defines legal status transitions.
var ValidTransitions = map[ChangeStatus][]ChangeStatus{
	ChangeStatusDraft:     {ChangeStatusSubmitted},
	ChangeStatusSubmitted: {ChangeStatusReviewing, ChangeStatusApproved, ChangeStatusRejected},
	ChangeStatusReviewing: {ChangeStatusApproved, ChangeStatusRejected},
	ChangeStatusApproved:  {ChangeStatusApplied},
	ChangeStatusApplied:   {ChangeStatusVerified},
}

// CanTransitionTo checks if a status transition is valid.
func (cr *ChangeRequest) CanTransitionTo(next ChangeStatus) bool {
	for _, allowed := range ValidTransitions[cr.Status] {
		if allowed == next {
			return true
		}
	}
	return false
}
