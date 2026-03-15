package domain

// DeploymentEnv defines how an application is deployed in a specific environment.
// This is the infrastructure operator's concern: what compute and supporting
// services are needed, and how application services connect to them.
type DeploymentEnv struct {
	Name         string
	Environment  string             // e.g., development, staging, production
	App          string             // references AppArchitecture.Name
	Services     []*ServiceDeploySpec
	Dependencies []*InfraResource
	Bindings     []*Binding
	Network      *NetworkConfig
}

// ServiceDeploySpec defines the deployment configuration for a single service.
type ServiceDeploySpec struct {
	Name           string           // must match a ServiceSpec.Name in the referenced AppArchitecture
	Accepts        string           // asset type this service expects from the pipeline (e.g., docker-image)
	Version        string           // desired version / image tag (e.g., "v2.3.0")
	Compute        *ComputeSpec
	UpdateStrategy *UpdateStrategy  // how to roll out new versions
	Scaling        *ScalingPolicy   // auto-scaling rules
	HealthCheck    *HealthCheckSpec // liveness and readiness probes
}

// UpdateStrategy defines how new versions are rolled out.
type UpdateStrategy struct {
	Type           string     // rolling | blue-green | recreate
	MaxUnavailable int        // max instances that can be down during update
	Canary         *CanarySpec
}

// CanarySpec defines canary release parameters.
type CanarySpec struct {
	Instances         int      // number of instances to update first
	ObservationPeriod string   // e.g. "10m" — how long to observe before proceeding
	RollbackOn        []string // conditions that trigger automatic rollback, e.g. "error_rate > 1%"
}

// ScalingPolicy defines auto-scaling rules for a service.
type ScalingPolicy struct {
	Min     int              // minimum instance count
	Max     int              // maximum instance count
	Metrics []*ScalingMetric // metrics that drive scaling decisions
}

// ScalingMetric defines a single metric used for scaling decisions.
type ScalingMetric struct {
	Type   string // cpu | memory | custom
	Name   string // custom metric name (used when Type == "custom")
	Target string // target value, e.g. "70%" or "800"
}

// HealthCheckSpec defines liveness and readiness probes for a service.
type HealthCheckSpec struct {
	Liveness  *ProbeSpec
	Readiness *ProbeSpec
}

// ProbeSpec defines a single health check probe.
type ProbeSpec struct {
	HTTP             string // HTTP path to probe, e.g. /actuator/health
	Interval         string // check interval, e.g. "10s"
	Timeout          string // timeout per check, e.g. "5s"
	FailureThreshold int    // consecutive failures before marking unhealthy
}

// ComputeSpec describes the compute environment that will run the service.
type ComputeSpec struct {
	Type      string       // docker-container | kubernetes-pod | nginx-static | vm
	Resources *ResourceSpec
	Volumes   []*VolumeSpec
	Ports     []int
}

// ProvisionVia identifies the provisioning mechanism for an infrastructure resource.
type ProvisionVia string

const (
	ProvisionViaDocker    ProvisionVia = "docker"    // docker run
	ProvisionViaTerraform ProvisionVia = "terraform" // terraform apply
	ProvisionViaHelm      ProvisionVia = "helm"      // helm install
	ProvisionViaExternal  ProvisionVia = "external"  // pre-existing; no provisioning needed
)

// InfraProvision defines how an infrastructure resource is brought into existence.
// The active fields depend on the Via value.
type InfraProvision struct {
	Via ProvisionVia // docker | terraform | helm | external

	// docker: run a container image
	Image string
	Env   map[string]string // env vars injected into the container at startup

	// terraform: apply a module
	Module string
	Vars   map[string]interface{} // terraform input variables

	// helm: install a chart
	Chart  string
	Values map[string]interface{} // helm values

	// external: resource already exists; supply its reachable endpoint
	Endpoint string
}

// InfraResource defines a supporting infrastructure resource such as a database,
// cache, or message queue that one or more services depend on.
type InfraResource struct {
	Name       string
	Type       string                 // e.g., mysql:8.0, redis:7, kafka:3.6
	Provision  *InfraProvision        // how to provision this resource
	Resources  *ResourceSpec
	Config     map[string]interface{} // runtime parameters (port, database name, etc.)
	Topology   *InfraTopology         // high-availability topology (standalone, master-slave, cluster)
	Failover   *FailoverPolicy        // automatic failover rules
	Backup     *BackupPolicy          // backup schedule and retention
	Monitoring []*MonitoringAlert     // key metric alerts
}

// InfraTopology defines the high-availability topology of an infrastructure resource.
type InfraTopology struct {
	Mode   string // standalone | master-slave | cluster
	Slaves int    // number of slave/replica nodes (for master-slave mode)
}

// FailoverPolicy defines automatic failover rules for infrastructure resources.
type FailoverPolicy struct {
	Auto              bool   // whether automatic failover is enabled
	MaxReplicationLag string // max acceptable replication lag, e.g. "10s"
}

// BackupPolicy defines backup schedule and retention for infrastructure resources.
type BackupPolicy struct {
	Schedule  string // cron expression, e.g. "0 2 * * *"
	Retention string // retention period, e.g. "7d"
}

// MonitoringAlert defines a metric-based alert rule for infrastructure resources.
type MonitoringAlert struct {
	Metric    string // metric name, e.g. "mem_fragmentation_ratio"
	Threshold string // threshold value, e.g. "1.5" or "90%"
	Severity  string // warning | critical
}

// Binding connects a service to supporting infrastructure via environment variable
// injection. Value templates may reference infra properties using ${infra.field} syntax.
type Binding struct {
	Service  string
	Requires []*ConnectionRequirement // connectivity verification rules
	Env      map[string]string        // env var name → value template
}

// ConnectionRequirement defines a post-deployment connectivity check.
type ConnectionRequirement struct {
	Dependency string // infrastructure dependency name to verify
	Protocol   string // jdbc | redis | amqp | http
	Verify     string // verification command, e.g. "SELECT 1" or "PING"
	Timeout    string // timeout for the check, e.g. "10s"
}

// NetworkConfig defines the network topology for the deployment environment.
type NetworkConfig struct {
	Ingress  []*IngressSpec
	Egress   []*EgressRule    // outbound access control rules
	Policies []*NetworkPolicy // service-to-service access control
}

// EgressRule defines outbound access control for a service.
type EgressRule struct {
	Service string          // service name this rule applies to
	Allow   []*EgressTarget // allowed outbound targets
}

// EgressTarget defines a single allowed outbound destination.
type EgressTarget struct {
	Target   string // hostname or IP, e.g. "sms-gateway.internal"
	Port     int
	Protocol string // http | https | tcp
}

// NetworkPolicy defines service-to-service access control.
type NetworkPolicy struct {
	From  string   // source service name
	To    []string // allowed destination service names
	Ports []int    // allowed destination ports
}

// IngressSpec defines a single ingress entry point (load balancer / reverse proxy).
type IngressSpec struct {
	Name      string
	Type      string       // nginx | traefik | haproxy
	Bind      *BindSpec
	TLS       *TLSSpec
	Routes    []*RouteSpec
	Resources *ResourceSpec
}

// BindSpec defines the IP address and port bindings for an ingress.
type BindSpec struct {
	IP    string
	HTTP  int
	HTTPS int
}

// TLSSpec holds TLS certificate paths.
type TLSSpec struct {
	Cert string
	Key  string
}

// RouteSpec defines a single routing rule: HTTP path prefix → service:port.
type RouteSpec struct {
	Path    string
	Service string
	Port    int
}

// FindDependency returns the InfraResource with the given name, or nil.
func (e *DeploymentEnv) FindDependency(name string) *InfraResource {
	for _, d := range e.Dependencies {
		if d.Name == name {
			return d
		}
	}
	return nil
}

// FindServiceSpec returns the ServiceDeploySpec for the given service name, or nil.
func (e *DeploymentEnv) FindServiceSpec(name string) *ServiceDeploySpec {
	for _, s := range e.Services {
		if s.Name == name {
			return s
		}
	}
	return nil
}
