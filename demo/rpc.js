// Browser versions of the SQL functions the server calls through db.rpc().
import { registerRpc } from './memdb.js';

// Rate limiting is switched off in the demo so visitors can switch users as often as they like.
registerRpc('commons_bremse_zaehle', () => 1);
registerRpc('commons_bremse_zurueck', () => null);
