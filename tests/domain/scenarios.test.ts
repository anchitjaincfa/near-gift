import {describe,expect,it} from "vitest";
import {DEMO_SCENARIOS,scenarioById} from "../../src/lib/domain";
describe("26 canonical demo scenarios",()=>{
 it("contains every stable id exactly once",()=>{expect(DEMO_SCENARIOS).toHaveLength(26);expect(new Set(DEMO_SCENARIOS.map(x=>x.id)).size).toBe(26);expect(DEMO_SCENARIOS.map(x=>x.id)).toEqual(Array.from({length:26},(_,i)=>i+1));});
 it.each(DEMO_SCENARIOS)("$id $slug declares observable outcomes",scenario=>{expect(scenario.slug).toMatch(/^[a-z0-9-]+$/);expect(scenario.title.length).toBeGreaterThan(5);expect(scenario.expected.length).toBeGreaterThan(0);expect(scenario.expected.every(value=>!/[.@]|secret|token_value/i.test(value))).toBe(true);expect(scenarioById(scenario.id)).toBe(scenario);});
 it("has explicit coverage for every critical area",()=>{const areas=new Set(DEMO_SCENARIOS.map(x=>x.area));expect(areas).toEqual(new Set(["happy_path","matching","race","recovery","delivery","privacy","risk","payments","time","merchant"]));});
});
