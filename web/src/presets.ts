export interface InstancePreset {
  name: string;
  vcpu: number;
  memoryMib: number;
  allocatableCpuMillicores: number;
  allocatableMemoryMib: number;
  category: string;
  provider: string;
}

export const PRESETS: Record<string, InstancePreset> = {
  // --- AWS (EKS) ---
  'm5.xlarge': { name: 'm5.xlarge', vcpu: 4, memoryMib: 16384, allocatableCpuMillicores: 3920, allocatableMemoryMib: 15164, category: 'General Purpose', provider: 'aws' },
  'm5.2xlarge': { name: 'm5.2xlarge', vcpu: 8, memoryMib: 32768, allocatableCpuMillicores: 7920, allocatableMemoryMib: 31484, category: 'General Purpose', provider: 'aws' },
  'm5.4xlarge': { name: 'm5.4xlarge', vcpu: 16, memoryMib: 65536, allocatableCpuMillicores: 15920, allocatableMemoryMib: 64220, category: 'General Purpose', provider: 'aws' },
  'm5.8xlarge': { name: 'm5.8xlarge', vcpu: 32, memoryMib: 131072, allocatableCpuMillicores: 31920, allocatableMemoryMib: 128860, category: 'General Purpose', provider: 'aws' },
  'r5.xlarge': { name: 'r5.xlarge', vcpu: 4, memoryMib: 32768, allocatableCpuMillicores: 3920, allocatableMemoryMib: 31484, category: 'Memory Optimized', provider: 'aws' },
  'r5.2xlarge': { name: 'r5.2xlarge', vcpu: 8, memoryMib: 65536, allocatableCpuMillicores: 7920, allocatableMemoryMib: 64220, category: 'Memory Optimized', provider: 'aws' },
  'r5.4xlarge': { name: 'r5.4xlarge', vcpu: 16, memoryMib: 131072, allocatableCpuMillicores: 15920, allocatableMemoryMib: 128860, category: 'Memory Optimized', provider: 'aws' },
  'c5.xlarge': { name: 'c5.xlarge', vcpu: 4, memoryMib: 8192, allocatableCpuMillicores: 3920, allocatableMemoryMib: 7404, category: 'Compute Optimized', provider: 'aws' },
  'c5.2xlarge': { name: 'c5.2xlarge', vcpu: 8, memoryMib: 16384, allocatableCpuMillicores: 7920, allocatableMemoryMib: 15164, category: 'Compute Optimized', provider: 'aws' },
  'c5.4xlarge': { name: 'c5.4xlarge', vcpu: 16, memoryMib: 32768, allocatableCpuMillicores: 15920, allocatableMemoryMib: 31484, category: 'Compute Optimized', provider: 'aws' },
  // --- Azure (AKS) ---
  'Standard_D4s_v5': { name: 'Standard_D4s_v5', vcpu: 4, memoryMib: 16384, allocatableCpuMillicores: 3860, allocatableMemoryMib: 15634, category: 'General Purpose', provider: 'azure' },
  'Standard_D8s_v5': { name: 'Standard_D8s_v5', vcpu: 8, memoryMib: 32768, allocatableCpuMillicores: 7820, allocatableMemoryMib: 32018, category: 'General Purpose', provider: 'azure' },
  'Standard_D16s_v5': { name: 'Standard_D16s_v5', vcpu: 16, memoryMib: 65536, allocatableCpuMillicores: 15740, allocatableMemoryMib: 64786, category: 'General Purpose', provider: 'azure' },
  'Standard_E4s_v5': { name: 'Standard_E4s_v5', vcpu: 4, memoryMib: 32768, allocatableCpuMillicores: 3860, allocatableMemoryMib: 32018, category: 'Memory Optimized', provider: 'azure' },
  'Standard_E8s_v5': { name: 'Standard_E8s_v5', vcpu: 8, memoryMib: 65536, allocatableCpuMillicores: 7820, allocatableMemoryMib: 64786, category: 'Memory Optimized', provider: 'azure' },
  'Standard_E16s_v5': { name: 'Standard_E16s_v5', vcpu: 16, memoryMib: 131072, allocatableCpuMillicores: 15740, allocatableMemoryMib: 130322, category: 'Memory Optimized', provider: 'azure' },
  'Standard_F4s_v2': { name: 'Standard_F4s_v2', vcpu: 4, memoryMib: 8192, allocatableCpuMillicores: 3860, allocatableMemoryMib: 7442, category: 'Compute Optimized', provider: 'azure' },
  'Standard_F8s_v2': { name: 'Standard_F8s_v2', vcpu: 8, memoryMib: 16384, allocatableCpuMillicores: 7820, allocatableMemoryMib: 15634, category: 'Compute Optimized', provider: 'azure' },
  'Standard_F16s_v2': { name: 'Standard_F16s_v2', vcpu: 16, memoryMib: 32768, allocatableCpuMillicores: 15740, allocatableMemoryMib: 32018, category: 'Compute Optimized', provider: 'azure' },
  // --- GCP (GKE) ---
  'n2-standard-4': { name: 'n2-standard-4', vcpu: 4, memoryMib: 16384, allocatableCpuMillicores: 3920, allocatableMemoryMib: 13367, category: 'General Purpose', provider: 'gcp' },
  'n2-standard-8': { name: 'n2-standard-8', vcpu: 8, memoryMib: 32768, allocatableCpuMillicores: 7910, allocatableMemoryMib: 28768, category: 'General Purpose', provider: 'gcp' },
  'n2-standard-16': { name: 'n2-standard-16', vcpu: 16, memoryMib: 65536, allocatableCpuMillicores: 15890, allocatableMemoryMib: 59569, category: 'General Purpose', provider: 'gcp' },
  'n2-highmem-4': { name: 'n2-highmem-4', vcpu: 4, memoryMib: 32768, allocatableCpuMillicores: 3920, allocatableMemoryMib: 28768, category: 'Memory Optimized', provider: 'gcp' },
  'n2-highmem-8': { name: 'n2-highmem-8', vcpu: 8, memoryMib: 65536, allocatableCpuMillicores: 7910, allocatableMemoryMib: 59569, category: 'Memory Optimized', provider: 'gcp' },
  'n2-highmem-16': { name: 'n2-highmem-16', vcpu: 16, memoryMib: 131072, allocatableCpuMillicores: 15890, allocatableMemoryMib: 121173, category: 'Memory Optimized', provider: 'gcp' },
  'n2-highcpu-4': { name: 'n2-highcpu-4', vcpu: 4, memoryMib: 4096, allocatableCpuMillicores: 3920, allocatableMemoryMib: 2717, category: 'Compute Optimized', provider: 'gcp' },
  'n2-highcpu-8': { name: 'n2-highcpu-8', vcpu: 8, memoryMib: 8192, allocatableCpuMillicores: 7910, allocatableMemoryMib: 5994, category: 'Compute Optimized', provider: 'gcp' },
  'n2-highcpu-16': { name: 'n2-highcpu-16', vcpu: 16, memoryMib: 16384, allocatableCpuMillicores: 15890, allocatableMemoryMib: 13367, category: 'Compute Optimized', provider: 'gcp' },
};
