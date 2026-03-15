package api

import (
	"fmt"
	"regexp"

	"github.com/alm/domain"
)

// Node represents a graph node with position and data
type Node struct {
	ID   string         `json:"id"`
	Type string         `json:"type"`
	X    float64        `json:"x"`
	Y    float64        `json:"y"`
	Data map[string]any `json:"data"`
}

// Edge represents a directed edge between two nodes
type Edge struct {
	ID     string `json:"id"`
	Type   string `json:"type"`
	Source string `json:"source"`
	Target string `json:"target"`
	Label  string `json:"label,omitempty"`
}

// GraphData is the top-level response for the graph API
type GraphData struct {
	Nodes []Node `json:"nodes"`
	Edges []Edge `json:"edges"`
}

var bindingRefRe = regexp.MustCompile(`\$\{(\w[\w-]*)\.[^}]+\}`)

// BuildGraph constructs a runtime service map from the three DSL models.
//
// The graph has three layers:
//   - Ingress (top): gateway/load-balancer entry points
//   - Services (middle): application services with compute info merged in
//   - Infrastructure (bottom): databases, caches, message queues
//
// Edge types: route (ingress→service), dependsOn (service→service), binding (service→infra)
func BuildGraph(
	arch *domain.AppArchitecture,
	env *domain.DeploymentEnv,
	pipelines map[string]*domain.Pipeline,
) GraphData {
	var nodes []Node
	var edges []Edge

	// topological order for service positioning
	ordered, err := arch.TopologicalOrder()
	if err != nil {
		ordered = arch.Services
	}

	// ── Services ──────────────────────────────────────────────────────────
	for _, svc := range ordered {
		data := map[string]any{
			"name":       svc.Name,
			"pipeline":   svc.Pipeline,
			"repository": svc.Repository,
		}

		// merge deploy/compute data if env is available
		if env != nil {
			if spec := env.FindServiceSpec(svc.Name); spec != nil {
				data["version"] = spec.Version
				data["accepts"] = spec.Accepts
				if spec.Compute != nil {
					data["computeType"] = spec.Compute.Type
					if spec.Compute.Resources != nil {
						data["cpu"] = spec.Compute.Resources.CPU
						data["memory"] = spec.Compute.Resources.Memory
						data["replicas"] = spec.Compute.Resources.Replicas
					}
					data["ports"] = spec.Compute.Ports
				}
				if spec.UpdateStrategy != nil {
					us := map[string]any{"type": spec.UpdateStrategy.Type}
					if spec.UpdateStrategy.MaxUnavailable > 0 {
						us["max_unavailable"] = spec.UpdateStrategy.MaxUnavailable
					}
					if spec.UpdateStrategy.Canary != nil {
						us["canary"] = map[string]any{
							"instances":          spec.UpdateStrategy.Canary.Instances,
							"observation_period": spec.UpdateStrategy.Canary.ObservationPeriod,
							"rollback_on":        spec.UpdateStrategy.Canary.RollbackOn,
						}
					}
					data["update_strategy"] = us
				}
				if spec.Scaling != nil {
					data["scaling"] = map[string]any{
						"min": spec.Scaling.Min,
						"max": spec.Scaling.Max,
					}
				}
				if spec.HealthCheck != nil {
					hc := map[string]any{}
					if spec.HealthCheck.Liveness != nil {
						hc["liveness"] = spec.HealthCheck.Liveness.HTTP
					}
					if spec.HealthCheck.Readiness != nil {
						hc["readiness"] = spec.HealthCheck.Readiness.HTTP
					}
					data["health_check"] = hc
				}
			}
		}

		nodes = append(nodes, Node{
			ID:   "svc-" + svc.Name,
			Type: "service",
			Data: data,
		})

		// dependsOn edges (service → service)
		for _, dep := range svc.DependsOn {
			edges = append(edges, Edge{
				ID:     fmt.Sprintf("dep-%s-%s", svc.Name, dep),
				Type:   "dependsOn",
				Source: "svc-" + svc.Name,
				Target: "svc-" + dep,
			})
		}
	}

	if env == nil {
		return GraphData{Nodes: nodes, Edges: edges}
	}

	// ── Infrastructure ────────────────────────────────────────────────────
	for _, dep := range env.Dependencies {
		via := ""
		if dep.Provision != nil {
			via = string(dep.Provision.Via)
		}
		topoMode := ""
		topoSlaves := 0
		if dep.Topology != nil {
			topoMode = dep.Topology.Mode
			topoSlaves = dep.Topology.Slaves
		}
		nodes = append(nodes, Node{
			ID:   "inf-" + dep.Name,
			Type: "infra",
			Data: map[string]any{
				"name":     dep.Name,
				"type":     dep.Type,
				"provision": via,
				"topology": topoMode,
				"slaves":   topoSlaves,
			},
		})
	}

	// ── Ingress ───────────────────────────────────────────────────────────
	if env.Network != nil {
		for _, ing := range env.Network.Ingress {
			routeCount := len(ing.Routes)
			bindData := map[string]any{}
			if ing.Bind != nil {
				bindData["http"] = ing.Bind.HTTP
				bindData["https"] = ing.Bind.HTTPS
				bindData["ip"] = ing.Bind.IP
			}
			routes := make([]map[string]any, 0, routeCount)
			for _, r := range ing.Routes {
				routes = append(routes, map[string]any{
					"path":    r.Path,
					"service": r.Service,
					"port":    r.Port,
				})
			}
			nodes = append(nodes, Node{
				ID:   "ing-" + ing.Name,
				Type: "ingress",
				Data: map[string]any{
					"name":   ing.Name,
					"type":   ing.Type,
					"bind":   bindData,
					"routes": routes,
				},
			})

			// route edges (ingress → service)
			seen := make(map[string]bool)
			for _, route := range ing.Routes {
				if seen[route.Service] {
					continue
				}
				seen[route.Service] = true
				edges = append(edges, Edge{
					ID:     fmt.Sprintf("route-%s-%s", ing.Name, route.Service),
					Type:   "route",
					Source: "ing-" + ing.Name,
					Target: "svc-" + route.Service,
					Label:  route.Path,
				})
			}
		}
	}

	// ── Egress (service → external) ──────────────────────────────────────
	if env.Network != nil {
		seenExternal := make(map[string]bool)
		for _, eg := range env.Network.Egress {
			for _, allow := range eg.Allow {
				// Create external node if not already created
				extID := "ext-" + allow.Target
				if !seenExternal[allow.Target] {
					seenExternal[allow.Target] = true
					nodes = append(nodes, Node{
						ID:   extID,
						Type: "external",
						Data: map[string]any{
							"name":     allow.Target,
							"port":     allow.Port,
							"protocol": allow.Protocol,
						},
					})
				}
				// Egress edge: service → external
				edges = append(edges, Edge{
					ID:     fmt.Sprintf("egress-%s-%s", eg.Service, allow.Target),
					Type:   "egress",
					Source: "svc-" + eg.Service,
					Target: extID,
					Label:  fmt.Sprintf("%s:%d", allow.Protocol, allow.Port),
				})
			}
		}
	}

	// ── Binding edges (service → infra) ───────────────────────────────────
	for _, binding := range env.Bindings {
		for _, req := range binding.Requires {
			edges = append(edges, Edge{
				ID:     fmt.Sprintf("bind-%s-%s", binding.Service, req.Dependency),
				Type:   "binding",
				Source: "svc-" + binding.Service,
				Target: "inf-" + req.Dependency,
				Label:  req.Protocol,
			})
		}
		// fallback: parse ${infraName.field} if no explicit requires
		if len(binding.Requires) == 0 {
			refs := extractInfraRefs(binding.Env)
			for infraName := range refs {
				edges = append(edges, Edge{
					ID:     fmt.Sprintf("bind-%s-%s", binding.Service, infraName),
					Type:   "binding",
					Source: "svc-" + binding.Service,
					Target: "inf-" + infraName,
				})
			}
		}
	}

	return GraphData{Nodes: nodes, Edges: edges}
}

// extractInfraRefs parses env-value templates and returns unique infra resource names referenced.
func extractInfraRefs(envMap map[string]string) map[string]bool {
	refs := make(map[string]bool)
	for _, val := range envMap {
		matches := bindingRefRe.FindAllStringSubmatch(val, -1)
		for _, m := range matches {
			if len(m) >= 2 {
				refs[m[1]] = true
			}
		}
	}
	return refs
}
