package dsl

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/alm/domain"
	"gopkg.in/yaml.v3"
)

// deployEnvDSL mirrors the DeploymentEnv YAML structure.
type deployEnvDSL struct {
	Kind         string             `yaml:"kind"`
	Name         string             `yaml:"name"`
	Environment  string             `yaml:"environment"`
	App          string             `yaml:"app"`
	Services     []serviceDeployDSL `yaml:"services"`
	Dependencies []infraResDSL      `yaml:"dependencies"`
	Bindings     []bindingDSL       `yaml:"bindings"`
	Network      *networkDSL        `yaml:"network"`
}

type serviceDeployDSL struct {
	Name           string             `yaml:"name"`
	Accepts        string             `yaml:"accepts"`
	Version        string             `yaml:"version,omitempty"`
	Compute        *computeDSL        `yaml:"compute"`
	UpdateStrategy *updateStrategyDSL `yaml:"update_strategy,omitempty"`
	Scaling        *scalingDSL        `yaml:"scaling,omitempty"`
	HealthCheck    *healthCheckDSL    `yaml:"health_check,omitempty"`
}

type updateStrategyDSL struct {
	Type           string     `yaml:"type"`
	MaxUnavailable int        `yaml:"max_unavailable,omitempty"`
	Canary         *canaryDSL `yaml:"canary,omitempty"`
}

type canaryDSL struct {
	Instances         int      `yaml:"instances"`
	ObservationPeriod string   `yaml:"observation_period"`
	RollbackOn        []string `yaml:"rollback_on,omitempty"`
}

type scalingDSL struct {
	Min     int                `yaml:"min"`
	Max     int                `yaml:"max"`
	Metrics []scalingMetricDSL `yaml:"metrics,omitempty"`
}

type scalingMetricDSL struct {
	Type   string `yaml:"type"`
	Name   string `yaml:"name,omitempty"`
	Target string `yaml:"target"`
}

type healthCheckDSL struct {
	Liveness  *probeDSL `yaml:"liveness,omitempty"`
	Readiness *probeDSL `yaml:"readiness,omitempty"`
}

type probeDSL struct {
	HTTP             string `yaml:"http"`
	Interval         string `yaml:"interval,omitempty"`
	Timeout          string `yaml:"timeout,omitempty"`
	FailureThreshold int    `yaml:"failure_threshold,omitempty"`
}

type computeDSL struct {
	Type      string       `yaml:"type"`
	Resources *resourceDSL `yaml:"resources"`
	Volumes   []volumeDSL  `yaml:"volumes"`
	Ports     []int        `yaml:"ports"`
}

type resourceDSL struct {
	CPU      string `yaml:"cpu"`
	Memory   string `yaml:"memory"`
	Storage  string `yaml:"storage"`
	Replicas int    `yaml:"replicas"`
}

type volumeDSL struct {
	Name  string `yaml:"name"`
	Size  string `yaml:"size"`
	Mount string `yaml:"mount"`
}

type infraResDSL struct {
	Name       string                 `yaml:"name"`
	Type       string                 `yaml:"type"`
	Provision  *provisionDSL          `yaml:"provision"`
	Resources  *resourceDSL           `yaml:"resources"`
	Config     map[string]interface{} `yaml:"config"`
	Topology   *infraTopologyDSL      `yaml:"topology,omitempty"`
	Failover   *failoverDSL           `yaml:"failover,omitempty"`
	Backup     *backupDSL             `yaml:"backup,omitempty"`
	Monitoring []monitoringAlertDSL   `yaml:"monitoring,omitempty"`
}

type infraTopologyDSL struct {
	Mode   string `yaml:"mode"`
	Slaves int    `yaml:"slaves,omitempty"`
}

type failoverDSL struct {
	Auto              bool   `yaml:"auto"`
	MaxReplicationLag string `yaml:"max_replication_lag,omitempty"`
}

type backupDSL struct {
	Schedule  string `yaml:"schedule"`
	Retention string `yaml:"retention"`
}

type monitoringAlertDSL struct {
	Metric    string `yaml:"metric"`
	Threshold string `yaml:"threshold"`
	Severity  string `yaml:"severity"`
}

type provisionDSL struct {
	Via      string                 `yaml:"via"`
	Image    string                 `yaml:"image"`
	Env      map[string]string      `yaml:"env"`
	Module   string                 `yaml:"module"`
	Vars     map[string]interface{} `yaml:"vars"`
	Chart    string                 `yaml:"chart"`
	Values   map[string]interface{} `yaml:"values"`
	Endpoint string                 `yaml:"endpoint"`
}

type bindingDSL struct {
	Service  string               `yaml:"service"`
	Requires []connectionReqDSL   `yaml:"requires,omitempty"`
	Env      map[string]string    `yaml:"env"`
}

type connectionReqDSL struct {
	Dependency string `yaml:"dependency"`
	Protocol   string `yaml:"protocol"`
	Verify     string `yaml:"verify"`
	Timeout    string `yaml:"timeout,omitempty"`
}

type networkDSL struct {
	Ingress  []ingressDSL      `yaml:"ingress"`
	Egress   []egressRuleDSL   `yaml:"egress,omitempty"`
	Policies []networkPolicyDSL `yaml:"policies,omitempty"`
}

type egressRuleDSL struct {
	Service string            `yaml:"service"`
	Allow   []egressTargetDSL `yaml:"allow"`
}

type egressTargetDSL struct {
	Target   string `yaml:"target"`
	Port     int    `yaml:"port"`
	Protocol string `yaml:"protocol"`
}

type networkPolicyDSL struct {
	From  string   `yaml:"from"`
	To    []string `yaml:"to"`
	Ports []int    `yaml:"ports"`
}

type ingressDSL struct {
	Name      string       `yaml:"name"`
	Type      string       `yaml:"type"`
	Bind      *bindDSL     `yaml:"bind"`
	TLS       *tlsDSL      `yaml:"tls"`
	Routes    []routeDSL   `yaml:"routes"`
	Resources *resourceDSL `yaml:"resources"`
}

type bindDSL struct {
	IP    string `yaml:"ip"`
	HTTP  int    `yaml:"http"`
	HTTPS int    `yaml:"https"`
}

type tlsDSL struct {
	Cert string `yaml:"cert"`
	Key  string `yaml:"key"`
}

type routeDSL struct {
	Path    string `yaml:"path"`
	Service string `yaml:"service"`
	Port    int    `yaml:"port"`
}

// ParseDeploymentEnv reads a DeploymentEnv YAML file and returns a domain.DeploymentEnv.
func ParseDeploymentEnv(path string) (*domain.DeploymentEnv, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("reading deployment env file %s: %w", path, err)
	}
	return parseDeployEnvBytes(data, path)
}

func parseDeployEnvBytes(data []byte, source string) (*domain.DeploymentEnv, error) {
	var d deployEnvDSL
	if err := yaml.Unmarshal(data, &d); err != nil {
		return nil, fmt.Errorf("parsing deployment env YAML %s: %w", source, err)
	}

	if d.Kind != "DeploymentEnv" {
		return nil, fmt.Errorf("%s: expected kind DeploymentEnv, got %q", source, d.Kind)
	}
	if d.Name == "" {
		return nil, fmt.Errorf("%s: deployment env name is required", source)
	}
	if d.App == "" {
		return nil, fmt.Errorf("%s: deployment env must reference an app (app field)", source)
	}

	env := &domain.DeploymentEnv{
		Name:        d.Name,
		Environment: d.Environment,
		App:         d.App,
	}

	for i, s := range d.Services {
		if s.Name == "" {
			return nil, fmt.Errorf("%s: services[%d] name is required", source, i)
		}
		if s.Accepts == "" {
			return nil, fmt.Errorf("%s: service %q must declare which asset type it accepts", source, s.Name)
		}
		env.Services = append(env.Services, &domain.ServiceDeploySpec{
			Name:           s.Name,
			Accepts:        s.Accepts,
			Version:        s.Version,
			Compute:        toComputeSpec(s.Compute),
			UpdateStrategy: toUpdateStrategy(s.UpdateStrategy),
			Scaling:        toScalingPolicy(s.Scaling),
			HealthCheck:    toHealthCheck(s.HealthCheck),
		})
	}

	for i, dep := range d.Dependencies {
		if dep.Name == "" {
			return nil, fmt.Errorf("%s: dependencies[%d] name is required", source, i)
		}
		if dep.Type == "" {
			return nil, fmt.Errorf("%s: dependency %q must declare its type", source, dep.Name)
		}
		provision, err := toInfraProvision(dep.Provision, dep.Name, source)
		if err != nil {
			return nil, err
		}
		env.Dependencies = append(env.Dependencies, &domain.InfraResource{
			Name:       dep.Name,
			Type:       dep.Type,
			Provision:  provision,
			Resources:  toResourceSpec(dep.Resources),
			Config:     dep.Config,
			Topology:   toInfraTopology(dep.Topology),
			Failover:   toFailoverPolicy(dep.Failover),
			Backup:     toBackupPolicy(dep.Backup),
			Monitoring: toMonitoringAlerts(dep.Monitoring),
		})
	}

	for _, b := range d.Bindings {
		binding := &domain.Binding{
			Service: b.Service,
			Env:     b.Env,
		}
		for _, r := range b.Requires {
			binding.Requires = append(binding.Requires, &domain.ConnectionRequirement{
				Dependency: r.Dependency,
				Protocol:   r.Protocol,
				Verify:     r.Verify,
				Timeout:    r.Timeout,
			})
		}
		env.Bindings = append(env.Bindings, binding)
	}

	if d.Network != nil {
		env.Network = &domain.NetworkConfig{}
		for _, ing := range d.Network.Ingress {
			spec := &domain.IngressSpec{
				Name:      ing.Name,
				Type:      ing.Type,
				Resources: toResourceSpec(ing.Resources),
			}
			if ing.Bind != nil {
				spec.Bind = &domain.BindSpec{
					IP:    ing.Bind.IP,
					HTTP:  ing.Bind.HTTP,
					HTTPS: ing.Bind.HTTPS,
				}
			}
			if ing.TLS != nil {
				spec.TLS = &domain.TLSSpec{Cert: ing.TLS.Cert, Key: ing.TLS.Key}
			}
			for _, r := range ing.Routes {
				spec.Routes = append(spec.Routes, &domain.RouteSpec{
					Path:    r.Path,
					Service: r.Service,
					Port:    r.Port,
				})
			}
			env.Network.Ingress = append(env.Network.Ingress, spec)
		}
		for _, eg := range d.Network.Egress {
			rule := &domain.EgressRule{Service: eg.Service}
			for _, t := range eg.Allow {
				rule.Allow = append(rule.Allow, &domain.EgressTarget{
					Target:   t.Target,
					Port:     t.Port,
					Protocol: t.Protocol,
				})
			}
			env.Network.Egress = append(env.Network.Egress, rule)
		}
		for _, p := range d.Network.Policies {
			env.Network.Policies = append(env.Network.Policies, &domain.NetworkPolicy{
				From:  p.From,
				To:    p.To,
				Ports: p.Ports,
			})
		}
	}

	return env, nil
}

// WriteDeploymentEnv serializes a domain.DeploymentEnv to YAML and writes
// it to the given path. The output is validated via round-trip parsing.
func WriteDeploymentEnv(path string, env *domain.DeploymentEnv) error {
	d := deployEnvDSL{
		Kind:        "DeploymentEnv",
		Name:        env.Name,
		Environment: env.Environment,
		App:         env.App,
	}

	for _, svc := range env.Services {
		sd := serviceDeployDSL{Name: svc.Name, Accepts: svc.Accepts, Version: svc.Version}
		if svc.Compute != nil {
			sd.Compute = &computeDSL{
				Type:  svc.Compute.Type,
				Ports: svc.Compute.Ports,
			}
			if svc.Compute.Resources != nil {
				sd.Compute.Resources = &resourceDSL{
					CPU: svc.Compute.Resources.CPU, Memory: svc.Compute.Resources.Memory,
					Storage: svc.Compute.Resources.Storage, Replicas: svc.Compute.Resources.Replicas,
				}
			}
			for _, v := range svc.Compute.Volumes {
				sd.Compute.Volumes = append(sd.Compute.Volumes, volumeDSL{Name: v.Name, Size: v.Size, Mount: v.Mount})
			}
		}
		if svc.UpdateStrategy != nil {
			sd.UpdateStrategy = &updateStrategyDSL{
				Type:           svc.UpdateStrategy.Type,
				MaxUnavailable: svc.UpdateStrategy.MaxUnavailable,
			}
			if svc.UpdateStrategy.Canary != nil {
				sd.UpdateStrategy.Canary = &canaryDSL{
					Instances:         svc.UpdateStrategy.Canary.Instances,
					ObservationPeriod: svc.UpdateStrategy.Canary.ObservationPeriod,
					RollbackOn:        svc.UpdateStrategy.Canary.RollbackOn,
				}
			}
		}
		if svc.Scaling != nil {
			sd.Scaling = &scalingDSL{Min: svc.Scaling.Min, Max: svc.Scaling.Max}
			for _, m := range svc.Scaling.Metrics {
				sd.Scaling.Metrics = append(sd.Scaling.Metrics, scalingMetricDSL{
					Type: m.Type, Name: m.Name, Target: m.Target,
				})
			}
		}
		if svc.HealthCheck != nil {
			sd.HealthCheck = &healthCheckDSL{}
			if svc.HealthCheck.Liveness != nil {
				sd.HealthCheck.Liveness = fromProbeSpec(svc.HealthCheck.Liveness)
			}
			if svc.HealthCheck.Readiness != nil {
				sd.HealthCheck.Readiness = fromProbeSpec(svc.HealthCheck.Readiness)
			}
		}
		d.Services = append(d.Services, sd)
	}

	for _, dep := range env.Dependencies {
		ir := infraResDSL{Name: dep.Name, Type: dep.Type, Config: dep.Config}
		if dep.Resources != nil {
			ir.Resources = &resourceDSL{
				CPU: dep.Resources.CPU, Memory: dep.Resources.Memory,
				Storage: dep.Resources.Storage, Replicas: dep.Resources.Replicas,
			}
		}
		if dep.Provision != nil {
			ir.Provision = &provisionDSL{
				Via: string(dep.Provision.Via), Image: dep.Provision.Image, Env: dep.Provision.Env,
				Module: dep.Provision.Module, Vars: dep.Provision.Vars,
				Chart: dep.Provision.Chart, Values: dep.Provision.Values,
				Endpoint: dep.Provision.Endpoint,
			}
		}
		if dep.Topology != nil {
			ir.Topology = &infraTopologyDSL{Mode: dep.Topology.Mode, Slaves: dep.Topology.Slaves}
		}
		if dep.Failover != nil {
			ir.Failover = &failoverDSL{Auto: dep.Failover.Auto, MaxReplicationLag: dep.Failover.MaxReplicationLag}
		}
		if dep.Backup != nil {
			ir.Backup = &backupDSL{Schedule: dep.Backup.Schedule, Retention: dep.Backup.Retention}
		}
		for _, ma := range dep.Monitoring {
			ir.Monitoring = append(ir.Monitoring, monitoringAlertDSL{
				Metric: ma.Metric, Threshold: ma.Threshold, Severity: ma.Severity,
			})
		}
		d.Dependencies = append(d.Dependencies, ir)
	}

	for _, b := range env.Bindings {
		bd := bindingDSL{Service: b.Service, Env: b.Env}
		for _, r := range b.Requires {
			bd.Requires = append(bd.Requires, connectionReqDSL{
				Dependency: r.Dependency, Protocol: r.Protocol,
				Verify: r.Verify, Timeout: r.Timeout,
			})
		}
		d.Bindings = append(d.Bindings, bd)
	}

	hasNetworkContent := env.Network != nil && (len(env.Network.Ingress) > 0 || len(env.Network.Egress) > 0 || len(env.Network.Policies) > 0)
	if hasNetworkContent {
		d.Network = &networkDSL{}
		for _, ing := range env.Network.Ingress {
			ig := ingressDSL{Name: ing.Name, Type: ing.Type}
			if ing.Bind != nil {
				ig.Bind = &bindDSL{IP: ing.Bind.IP, HTTP: ing.Bind.HTTP, HTTPS: ing.Bind.HTTPS}
			}
			if ing.TLS != nil {
				ig.TLS = &tlsDSL{Cert: ing.TLS.Cert, Key: ing.TLS.Key}
			}
			if ing.Resources != nil {
				ig.Resources = &resourceDSL{CPU: ing.Resources.CPU, Memory: ing.Resources.Memory}
			}
			for _, r := range ing.Routes {
				ig.Routes = append(ig.Routes, routeDSL{Path: r.Path, Service: r.Service, Port: r.Port})
			}
			d.Network.Ingress = append(d.Network.Ingress, ig)
		}
		for _, eg := range env.Network.Egress {
			erd := egressRuleDSL{Service: eg.Service}
			for _, t := range eg.Allow {
				erd.Allow = append(erd.Allow, egressTargetDSL{
					Target: t.Target, Port: t.Port, Protocol: t.Protocol,
				})
			}
			d.Network.Egress = append(d.Network.Egress, erd)
		}
		for _, p := range env.Network.Policies {
			d.Network.Policies = append(d.Network.Policies, networkPolicyDSL{
				From: p.From, To: p.To, Ports: p.Ports,
			})
		}
	}

	data, err := yaml.Marshal(&d)
	if err != nil {
		return fmt.Errorf("marshal deployment env: %w", err)
	}

	if _, err := parseDeployEnvBytes(data, path); err != nil {
		return fmt.Errorf("validation failed: %w", err)
	}

	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		return fmt.Errorf("create directory: %w", err)
	}
	return os.WriteFile(path, data, 0644)
}

// ---- helpers ---------------------------------------------------------------

func toComputeSpec(c *computeDSL) *domain.ComputeSpec {
	if c == nil {
		return nil
	}
	spec := &domain.ComputeSpec{
		Type:      c.Type,
		Resources: toResourceSpec(c.Resources),
		Ports:     c.Ports,
	}
	for _, v := range c.Volumes {
		spec.Volumes = append(spec.Volumes, &domain.VolumeSpec{
			Name:  v.Name,
			Size:  v.Size,
			Mount: v.Mount,
		})
	}
	return spec
}

func toInfraProvision(p *provisionDSL, name, source string) (*domain.InfraProvision, error) {
	if p == nil {
		return nil, nil
	}
	via := domain.ProvisionVia(p.Via)
	switch via {
	case domain.ProvisionViaDocker:
		if p.Image == "" {
			return nil, fmt.Errorf("%s: dependency %q provision via docker requires an image", source, name)
		}
	case domain.ProvisionViaTerraform:
		if p.Module == "" {
			return nil, fmt.Errorf("%s: dependency %q provision via terraform requires a module path", source, name)
		}
	case domain.ProvisionViaHelm:
		if p.Chart == "" {
			return nil, fmt.Errorf("%s: dependency %q provision via helm requires a chart", source, name)
		}
	case domain.ProvisionViaExternal:
		if p.Endpoint == "" {
			return nil, fmt.Errorf("%s: dependency %q provision via external requires an endpoint", source, name)
		}
	default:
		return nil, fmt.Errorf("%s: dependency %q has unknown provision via %q (allowed: docker, terraform, helm, external)",
			source, name, p.Via)
	}
	return &domain.InfraProvision{
		Via:      via,
		Image:    p.Image,
		Env:      p.Env,
		Module:   p.Module,
		Vars:     p.Vars,
		Chart:    p.Chart,
		Values:   p.Values,
		Endpoint: p.Endpoint,
	}, nil
}

func toResourceSpec(r *resourceDSL) *domain.ResourceSpec {
	if r == nil {
		return nil
	}
	return &domain.ResourceSpec{
		CPU:      r.CPU,
		Memory:   r.Memory,
		Storage:  r.Storage,
		Replicas: r.Replicas,
	}
}

func toUpdateStrategy(u *updateStrategyDSL) *domain.UpdateStrategy {
	if u == nil {
		return nil
	}
	s := &domain.UpdateStrategy{
		Type:           u.Type,
		MaxUnavailable: u.MaxUnavailable,
	}
	if u.Canary != nil {
		s.Canary = &domain.CanarySpec{
			Instances:         u.Canary.Instances,
			ObservationPeriod: u.Canary.ObservationPeriod,
			RollbackOn:        u.Canary.RollbackOn,
		}
	}
	return s
}

func toScalingPolicy(s *scalingDSL) *domain.ScalingPolicy {
	if s == nil {
		return nil
	}
	p := &domain.ScalingPolicy{Min: s.Min, Max: s.Max}
	for _, m := range s.Metrics {
		p.Metrics = append(p.Metrics, &domain.ScalingMetric{
			Type: m.Type, Name: m.Name, Target: m.Target,
		})
	}
	return p
}

func toHealthCheck(h *healthCheckDSL) *domain.HealthCheckSpec {
	if h == nil {
		return nil
	}
	spec := &domain.HealthCheckSpec{}
	if h.Liveness != nil {
		spec.Liveness = toProbeSpec(h.Liveness)
	}
	if h.Readiness != nil {
		spec.Readiness = toProbeSpec(h.Readiness)
	}
	return spec
}

func toProbeSpec(p *probeDSL) *domain.ProbeSpec {
	if p == nil {
		return nil
	}
	return &domain.ProbeSpec{
		HTTP:             p.HTTP,
		Interval:         p.Interval,
		Timeout:          p.Timeout,
		FailureThreshold: p.FailureThreshold,
	}
}

func fromProbeSpec(p *domain.ProbeSpec) *probeDSL {
	if p == nil {
		return nil
	}
	return &probeDSL{
		HTTP:             p.HTTP,
		Interval:         p.Interval,
		Timeout:          p.Timeout,
		FailureThreshold: p.FailureThreshold,
	}
}

func toInfraTopology(t *infraTopologyDSL) *domain.InfraTopology {
	if t == nil {
		return nil
	}
	return &domain.InfraTopology{Mode: t.Mode, Slaves: t.Slaves}
}

func toFailoverPolicy(f *failoverDSL) *domain.FailoverPolicy {
	if f == nil {
		return nil
	}
	return &domain.FailoverPolicy{Auto: f.Auto, MaxReplicationLag: f.MaxReplicationLag}
}

func toBackupPolicy(b *backupDSL) *domain.BackupPolicy {
	if b == nil {
		return nil
	}
	return &domain.BackupPolicy{Schedule: b.Schedule, Retention: b.Retention}
}

func toMonitoringAlerts(alerts []monitoringAlertDSL) []*domain.MonitoringAlert {
	if len(alerts) == 0 {
		return nil
	}
	result := make([]*domain.MonitoringAlert, 0, len(alerts))
	for _, a := range alerts {
		result = append(result, &domain.MonitoringAlert{
			Metric: a.Metric, Threshold: a.Threshold, Severity: a.Severity,
		})
	}
	return result
}
