export interface InstancePreset {
  name: string;
  vcpu: number;
  memoryMib: number;
  allocatableCpuMillicores: number;
  allocatableMemoryMib: number;
  category: string;
}

export const PRESETS: Record<string, InstancePreset> = {
  'm5.xlarge': { name: 'm5.xlarge', vcpu: 4, memoryMib: 16384, allocatableCpuMillicores: 3920, allocatableMemoryMib: 15164, category: 'General Purpose' },
  'm5.2xlarge': { name: 'm5.2xlarge', vcpu: 8, memoryMib: 32768, allocatableCpuMillicores: 7920, allocatableMemoryMib: 31484, category: 'General Purpose' },
  'm5.4xlarge': { name: 'm5.4xlarge', vcpu: 16, memoryMib: 65536, allocatableCpuMillicores: 15920, allocatableMemoryMib: 64220, category: 'General Purpose' },
  'm5.8xlarge': { name: 'm5.8xlarge', vcpu: 32, memoryMib: 131072, allocatableCpuMillicores: 31920, allocatableMemoryMib: 128860, category: 'General Purpose' },
  'r5.xlarge': { name: 'r5.xlarge', vcpu: 4, memoryMib: 32768, allocatableCpuMillicores: 3920, allocatableMemoryMib: 31484, category: 'Memory Optimized' },
  'r5.2xlarge': { name: 'r5.2xlarge', vcpu: 8, memoryMib: 65536, allocatableCpuMillicores: 7920, allocatableMemoryMib: 64220, category: 'Memory Optimized' },
  'r5.4xlarge': { name: 'r5.4xlarge', vcpu: 16, memoryMib: 131072, allocatableCpuMillicores: 15920, allocatableMemoryMib: 128860, category: 'Memory Optimized' },
  'c5.xlarge': { name: 'c5.xlarge', vcpu: 4, memoryMib: 8192, allocatableCpuMillicores: 3920, allocatableMemoryMib: 7404, category: 'Compute Optimized' },
  'c5.2xlarge': { name: 'c5.2xlarge', vcpu: 8, memoryMib: 16384, allocatableCpuMillicores: 7920, allocatableMemoryMib: 15164, category: 'Compute Optimized' },
  'c5.4xlarge': { name: 'c5.4xlarge', vcpu: 16, memoryMib: 32768, allocatableCpuMillicores: 15920, allocatableMemoryMib: 31484, category: 'Compute Optimized' },
};
