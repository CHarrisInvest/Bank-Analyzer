/**
 * The month a financial holding company loses its standing to a finding that falls past due
 * (10 §6.3, §7): the action is raised by the same month's report, and the restriction with it.
 * A bank with no business line. No shipped data.
 */
import {bankConfig,COMPLIANCE_PROGRAMS,CRA_RATINGS,ENFORCEMENT_ACTIONS,FINDING_KINDS} from '@denovo/config';
import {expect,it} from 'vitest';
import {createEngine,type DecisionPatch,type GameState} from '../src/index';
import {setup} from '../bin/servicing';

const engine=createEngine(bankConfig,{checkInvariants:true});
const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
const sign=(s:GameState,p:DecisionPatch)=>{const r=engine.submitDecisions(s,p);if(!r.ok)throw Error(JSON.stringify(r));};
/** An elected financial holding company in good standing, whose bank is under an informal action. */
function elected(){
 const s=engine.newGame({...setup,charter:'national'});
 sign(s,{filings:{bhc:true}});play(s,4);
 s.supervision.ratings.fill(2);s.cra.ratings[0]=CRA_RATINGS.indexOf('satisfactory')+1;s.supervision.nextExam=99;s.supervision.reportDue=-1;
 sign(s,{filings:{fhc:true}});play(s,3);
 s.enforcement.action=ENFORCEMENT_ACTIONS.indexOf('informal');
 return s;
}
/** Findings opened earlier whose deadline is this month, with programs too weak to meet them. */
function overdue(s:GameState){
 const m=s.meta.monthIndex;
 s.compliance.strength.fill(.2);
 [FINDING_KINDS.indexOf(COMPLIANCE_PROGRAMS[1])].forEach(kind=>s.supervision.findings.push({id:s.supervision.nextFinding++,kind,found:m-3,opened:m-2,deadline:m,met:0,status:1,closed:-1}));
 return m;
}
const told=(s:GameState,m:number)=>s.alerts.filter(a=>a.month===m&&(a.kind==='organization'||a.kind==='enforcementAction')).map(a=>a.policy);

it('restricts new activities in the month a finding past due raises the action, and lifts it once the action is gone',()=>{
 const s=elected();
 expect(engine.organization(s)).toMatchObject({structure:'fhc',restrictedSince:null});
 const m=overdue(s),before=engine.save(s);
 play(s);
 expect(ENFORCEMENT_ACTIONS[s.enforcement.action]).toBe('formal');
 expect(engine.organization(s)).toMatchObject({structure:'restrictedFhc',restrictedSince:m,cureDue:null});
 expect(told(s,m)).toEqual(['formal','New financial holding company activities and acquisitions are suspended.']);
 // The save checks the standing against the action, and the same month replays the same.
 const again=engine.load(before);
 play(again);
 expect(engine.save(engine.load(engine.save(s)))).toEqual(engine.save(again));
 // Told once, and held while the action stands.
 play(s);
 expect(s.organization.restrictedSince).toBe(m);
 expect(told(s,m+1)).toEqual([]);
 s.enforcement.action=0;s.supervision.findings=[];
 play(s);
 expect(engine.organization(s)).toMatchObject({structure:'fhc',restrictedSince:null});
});
it('starts the cure period of a bank short of capital or management as before',()=>{
 const s=elected(),m=s.meta.monthIndex;
 s.enforcement.action=0;s.supervision.ratings.fill(3);
 play(s);
 const {cureMonths}=bankConfig.applications.organization;
 expect(s.organization).toMatchObject({restrictedSince:m,cureDue:m+cureMonths});
 expect(told(s,m)).toEqual(['New financial holding company activities and acquisitions are suspended.','Restore capital and management eligibility within '+cureMonths+' months.']);
});
it('leaves a holding company that never elected alone, action or not',()=>{
 const s=engine.newGame({...setup,charter:'national'});
 sign(s,{filings:{bhc:true}});play(s,4);
 s.enforcement.action=ENFORCEMENT_ACTIONS.indexOf('formal');
 play(s);
 expect(s.organization).toMatchObject({fhcSince:null,restrictedSince:null,cureDue:null});
});
