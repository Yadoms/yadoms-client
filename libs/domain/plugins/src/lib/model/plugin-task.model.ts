export interface PluginTask {
  uuid: string;
  name?: string;
  /** From 0 to 100 */
  progression?: number;
  message?: string;
  /** Started, Success, Fail (or Error) */
  status?: string;
}
