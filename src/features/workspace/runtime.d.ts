import type { AttachedFile, GivenFile } from "./native";
export interface WorkspaceSnapshot {
  data: Record<string, unknown>;
  covers: [number, string][];
}
export interface WorkspaceDocument extends WorkspaceSnapshot {
  revision: number;
}
export interface WorkspaceServices {
  persist(snapshot: WorkspaceSnapshot): void;
  flush(): Promise<void>;
  readDocument?(): Promise<WorkspaceDocument>;
  refreshIcons(root: HTMLElement): void;
  openFile(kind: "backup" | "image" | "font"): Promise<File | null>;
  saveFile(
    name: string,
    type: string,
    content: string,
    token?: string | null,
  ): Promise<boolean>;
  attachFiles?(
    picked?: (count: number) => void,
    given?: GivenFile[],
  ): Promise<AttachedFile[]>;
  readAttached?(file: AttachedFile): Promise<Uint8Array>;
  discardAttached?(file: AttachedFile): Promise<void>;
  saveAttachment(name: string, data?: string, hash?: string): Promise<boolean>;
  openExternal(url: string): Promise<void>;
  mobile?: boolean;
  setAndroidAppearance?(mode: string): void;
  setWindowAppearance?(rendered: string): void;
  backups?(
    operation: string,
    name?: string,
    password?: string,
    content?: string,
  ): Promise<any>;
  updates?(operation: string, version?: string): Promise<any>;
  validateActions?(changes: unknown[]): Promise<any>;
  localSync?: boolean;
  lan?(
    operation: string,
    args?: Record<string, unknown>,
    document?: WorkspaceDocument,
  ): Promise<any>;
  credential?(
    operation: string,
    provider: string,
    value?: string,
  ): Promise<{ configured: boolean }>;
  request?(args: Record<string, unknown>): Promise<any>;
  cancelRequest?(requestId: string): Promise<void>;
  platform?(operation: string, args: Record<string, unknown>): Promise<any>;
  googleLogin?(clientId: string, clientSecret: string): Promise<any>;
}
export function mountWorkspace(
  root: HTMLElement,
  initialDocument: WorkspaceDocument,
  services: WorkspaceServices,
): {
  snapshot(): WorkspaceSnapshot;
  importWidgetCommands(commands: any[]): string[];
  refreshLayout(): void;
  startTutorialIfNew(): boolean;
  enableOverdueOffer(): boolean;
  tutorialOpen(): boolean;
  canSync(): boolean;
  applyRemote(snapshot: WorkspaceSnapshot): void;
  dispose(): void;
};
