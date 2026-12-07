// Single source of truth: package.json (kept in step with chart/Chart.yaml by CI on release tags).
import { version } from '../package.json';

export const APP_VERSION: string = version;
