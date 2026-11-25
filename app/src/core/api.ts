// Bridge between renderer and main process (exposed by the preload script).

export interface StageApi {
  loadCatalog(system: string): Promise<unknown>
  saveProject(text: string): Promise<string | null>
  openProject(): Promise<{ path: string; text: string } | null>
  saveMvr(data: Uint8Array): Promise<string | null>
}
