export type Account = { key: string; label: string; connected: boolean; enabled: boolean; welcome: boolean }
export type Status = { active: string | null; accounts: Account[] }
export class WorkspaceDenied extends Error {}
export async function chat<T>(action: string, args?: unknown) {
  const result = await window.forma!.chat(action, args)
  if (result.workspaceDenied) throw new WorkspaceDenied(result.error)
  if (result.error) throw Error(result.error)
  return result.value as T
}
