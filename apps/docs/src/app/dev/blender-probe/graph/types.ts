export type SocketDefault = number | boolean | string | number[] | null;

export interface GraphSocket {
  id: string;
  name: string;
  type: string;
  enabled: boolean;
  default?: SocketDefault;
}

export interface GraphNode {
  name: string;
  type: string;
  mute: boolean;
  props: Record<string, unknown>;
  inputs: GraphSocket[];
  outputs: GraphSocket[];
}

export interface GraphLink {
  from: string;
  fromSocket: string;
  to: string;
  toSocket: string;
}

export interface GraphTree {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface MaterialGraph {
  blender: string;
  workingSpace: string;
  material: string;
  tap: { groupPath: string[]; node: string; socket: string };
  root: GraphTree;
  groups: Record<string, GraphTree>;
}
