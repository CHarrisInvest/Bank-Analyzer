/** pairs.mts DENOVO START PART OF : every order alone and beside every other from one state of the processor's life. */
import {pairs} from './probe.mts';
import {args,starts} from './kit.mts';
const {b,O,saves}=starts(args[0]??'working'),bad=pairs(b,saves,O,Number(args[1]??0),Number(args[2]??1));
process.exit(bad.length?1:0);
