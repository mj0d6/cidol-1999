import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEPARTMENTS,
  EMPLOYEES,
  ORGANIZATION_NAME,
  getEmployeesByDepartment,
} from '../data/organization';
import {
  buildGuidedDronePath,
  DESKS,
  DRONE_DURATION_SEC,
  DRONE_KEYFRAMES,
  ROOMS,
  getRoomById,
  getZoneAtPosition,
  isPointWalkable,
  resolveMovementCollision,
  sampleDroneTimeline,
} from './floorplan';
import { matchVoiceNavigationTarget } from './voiceNavMatch';
import { generateSimulatedReply, getInitialMessages, getSuggestedPrompts } from '../simulation/dialogue';
import { buildCompleteVoiceManualMarkdown, resolveVoiceForEmployee } from '../data/employeeVoiceManual';

test('Organization has exact name and zero forbidden branding', () => {
  assert.equal(ORGANIZATION_NAME, 'منظومة التحصيل الرقمي');
  const dump = JSON.stringify({ DEPARTMENTS, EMPLOYEES }).toLowerCase();
  assert.equal(dump.includes('revans'), false);
});

test('Exactly 34 employees and 34 desks with 1-to-1 mapping', () => {
  assert.equal(EMPLOYEES.length, 34);
  assert.equal(DESKS.length, 34);

  const empIds = new Set(EMPLOYEES.map((e) => e.id));
  const deskEmpIds = new Set(DESKS.map((d) => d.employeeId));
  assert.equal(empIds.size, 34);
  assert.equal(deskEmpIds.size, 34);

  for (const id of empIds) {
    assert.equal(deskEmpIds.has(id), true, `Missing desk for ${id}`);
  }
});

test('Exact desk counts per department match 34-employee blueprint', () => {
  const expectedCounts: Record<string, number> = {
    ceo: 1,
    collections: 8,
    analytics: 4,
    financial: 4,
    cx: 4,
    quality: 3,
    tech_ai: 4,
    legal: 3,
    planning: 3,
    atrium: 0,
  };

  for (const [deptId, expected] of Object.entries(expectedCounts)) {
    const deptEmployees = getEmployeesByDepartment(deptId as any);
    const deptDesks = DESKS.filter((d) => d.departmentId === deptId);
    assert.equal(deptEmployees.length, expected, `Employee count mismatch for ${deptId}`);
    assert.equal(deptDesks.length, expected, `Desk count mismatch for ${deptId}`);
  }

  const operationalDepts = DEPARTMENTS.filter((d) => d.isOperationalDepartment);
  assert.equal(operationalDepts.length, 8);
});

test('Every desk sits inside its assigned 3x3 glass pavilion bounds', () => {
  for (const desk of DESKS) {
    const room = getRoomById(desk.departmentId);
    assert.ok(
      desk.x >= room.bounds.minX + 0.6 && desk.x <= room.bounds.maxX - 0.6,
      `Desk ${desk.employeeId} X=${desk.x} outside room ${room.id}`
    );
    assert.ok(
      desk.z >= room.bounds.minZ + 0.6 && desk.z <= room.bounds.maxZ - 0.6,
      `Desk ${desk.employeeId} Z=${desk.z} outside room ${room.id}`
    );
  }
});

test('Marble corridors and all 9 glass pavilion doorways are walkable', () => {
  // Marble corridors between 3x3 grid
  assert.equal(isPointWalkable(-7.25, 10), true);
  assert.equal(isPointWalkable(7.25, 10), true);
  assert.equal(isPointWalkable(0, 5.75), true);
  assert.equal(isPointWalkable(0, -5.75), true);

  // Doorways into pavilions
  assert.equal(isPointWalkable(-14.5, -7.5), true); // CEO
  assert.equal(isPointWalkable(0, -7.5), true); // Planning
  assert.equal(isPointWalkable(14.5, -7.5), true); // Financial
  assert.equal(isPointWalkable(13.0, 15.5), true); // Collections

  // Front entrance plaza spawn (0, 30.8) and forward walk through main glass doors (z = 23.0)
  assert.equal(isPointWalkable(0, 30.8), true);
  assert.equal(isPointWalkable(0, 23.0), true);
  const stepFwd = resolveMovementCollision(0, 30.8, 0, 29.8);
  assert.equal(stepFwd.z, 29.8);

  // Solid back walls block walking through
  assert.equal(isPointWalkable(0, -15.5), false);
});

test('Collision sliding resolves smoothly', () => {
  const res = resolveMovementCollision(0, -14.2, 0, -15.5);
  assert.equal(res.z, -14.2);
});

test('Zone lookup and drone walkthrough keyframes cover all pavilions', () => {
  assert.equal(getZoneAtPosition(0, 19), 'atrium');
  assert.equal(getZoneAtPosition(-14.5, -11.5), 'ceo');
  assert.equal(getZoneAtPosition(0, -11.5), 'planning');
  assert.equal(getZoneAtPosition(14.5, 11.5), 'collections');
  assert.equal(ROOMS.length, 10);
  assert.ok(DRONE_KEYFRAMES.length >= 8);
});

test('120-second drone walkthrough starts outside main door and tours every department sign and staff', () => {
  assert.equal(DRONE_DURATION_SEC, 120);
  assert.equal(DRONE_KEYFRAMES[0].phase, 'entrance');
  assert.ok(DRONE_KEYFRAMES[0].pos.z > 23.0, 'Drone tour starts outside the main building glass doors');

  const unitIds = ['ceo', 'collections', 'analytics', 'financial', 'cx', 'quality', 'tech_ai', 'legal', 'planning'];
  for (const id of unitIds) {
    assert.ok(
      DRONE_KEYFRAMES.some((k) => k.zoneId === id && k.phase === 'sign' && Boolean(k.signTitle)),
      `Missing signboard pause keyframe for ${id}`
    );
    assert.ok(
      DRONE_KEYFRAMES.some((k) => k.zoneId === id && k.phase === 'tour'),
      `Missing interior staff tour keyframe for ${id}`
    );
  }

  for (let t = 0; t <= 120; t += 2.5) {
    const sample = sampleDroneTimeline(t);
    assert.ok(Number.isFinite(sample.pos.x) && Number.isFinite(sample.pos.y) && Number.isFinite(sample.pos.z));
    assert.ok(Number.isFinite(sample.lookAt.x) && Number.isFinite(sample.lookAt.y) && Number.isFinite(sample.lookAt.z));
  }
});

test('Simulated dialogue generates tailored Arabic replies for all 34 employees', () => {
  for (const emp of EMPLOYEES) {
    const init = getInitialMessages(emp);
    assert.equal(init.length, 1);
    assert.ok(init[0].text.length > 10);

    const prompts = getSuggestedPrompts(emp);
    assert.equal(prompts.length, 4);

    const reply = generateSimulatedReply(emp, prompts[0].query);
    assert.equal(reply.includes(emp.responsibilities[0]), true);

    const screenReply = generateSimulatedReply(emp, prompts[2].query);
    assert.equal(screenReply.includes(emp.screenFocus), true);

    assert.equal(init[0].text.includes('آمرني'), false);
    assert.equal(init[0].text.includes('أخدمك'), false);
    assert.equal(reply.includes('آمرني'), false);
    assert.equal(reply.includes('أخدمك'), false);
  }
});

test('Voice navigation matcher and guided drone path resolve Arabic department commands accurately', () => {
  const legal = matchVoiceNavigationTarget('وديني إدارة المراجعة القانونية');
  assert.equal(legal?.zoneId, 'legal');

  const collections = matchVoiceNavigationTarget('خذني لقسم التحصيل');
  assert.equal(collections?.zoneId, 'collections');

  const ceo = matchVoiceNavigationTarget('ودني مكتب الرئيس التنفيذي');
  assert.equal(ceo?.zoneId, 'ceo');

  const path = buildGuidedDronePath({ x: 0, y: 2.25, z: 30.8 }, 'legal');
  assert.ok(path.waypoints.length >= 4, 'Guided path should route around reception via corridors');
  const lastPt = path.waypoints[path.waypoints.length - 1];
  assert.equal(getZoneAtPosition(lastPt.x, lastPt.z), 'legal');
});

test('All 34 characters have unique operational agentIds, valid departmentId codes, and valid managerAgentId hierarchy', () => {
  const expectedAgents = [
    'CEO-01',
    'D1-01', 'D1-02', 'D1-03', 'D1-04', 'D1-05', 'D1-06', 'D1-07', 'D1-08',
    'D2-01', 'D2-02', 'D2-03', 'D2-04',
    'D3-01', 'D3-02', 'D3-03', 'D3-04',
    'D4-01', 'D4-02', 'D4-03', 'D4-04',
    'D5-01', 'D5-02', 'D5-03',
    'D6-01', 'D6-02', 'D6-03', 'D6-04',
    'D7-01', 'D7-02', 'D7-03',
    'D8-01', 'D8-02', 'D8-03',
  ];
  const agentIds = EMPLOYEES.map((e) => e.agentId);
  assert.equal(new Set(agentIds).size, 34);
  assert.deepEqual([...agentIds].sort(), [...expectedAgents].sort());

  const agentSet = new Set(agentIds);
  for (const emp of EMPLOYEES) {
    if (emp.agentId === 'CEO-01') {
      assert.equal(emp.managerAgentId, null);
    } else {
      assert.ok(emp.managerAgentId && agentSet.has(emp.managerAgentId), `Invalid managerAgentId for ${emp.agentId}`);
    }
    const dept = DEPARTMENTS.find((d) => d.id === emp.zoneId);
    assert.ok(dept, `Missing dept for ${emp.id}`);
    assert.equal(emp.departmentId, dept.code);
  }
});

test('Complete voice manual covers all 34 employees, voices, instructions, and has zero forbidden branding', () => {
  const manual = buildCompleteVoiceManualMarkdown();
  assert.equal(manual.toLowerCase().includes('revans'), false);
  for (const emp of EMPLOYEES) {
    assert.ok(manual.includes(emp.id), `Missing employee id ${emp.id}`);
    assert.ok(manual.includes(emp.agentId), `Missing agentId ${emp.agentId}`);
    assert.ok(manual.includes(emp.firstName), `Missing employee name ${emp.firstName}`);
    assert.ok(manual.includes(emp.title), `Missing employee title ${emp.title}`);
    assert.ok(manual.includes(emp.greeting), `Missing employee greeting ${emp.id}`);
    assert.ok(manual.includes(emp.screenFocus), `Missing screen focus ${emp.id}`);
    assert.ok(manual.includes(resolveVoiceForEmployee(emp)), `Missing assigned voice ${emp.id}`);
    for (const resp of emp.responsibilities) {
      assert.ok(manual.includes(resp), `Missing responsibility for ${emp.id}`);
    }
  }
});
