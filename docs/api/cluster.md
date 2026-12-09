# Cluster API

## List Nodes

```
GET /api/cluster/nodes
```

Returns allocatable resources for each node in the cluster. Requires `rbac.clusterNodes=true` in the Helm chart (creates a ClusterRole with `get`/`list` on nodes).

**Response:** `200`

```json
[
  {
    "name": "kind-control-plane",
    "allocatable": {
      "cpu": "12",
      "memory": "32531Mi"
    },
    "labels": {
      "kubernetes.io/os": "linux",
      "node.kubernetes.io/instance-type": "m5.2xlarge"
    }
  }
]
```

::: tip
Use this data with the calculator — enter allocatable CPU and memory from your actual nodes instead of relying on presets.
:::
