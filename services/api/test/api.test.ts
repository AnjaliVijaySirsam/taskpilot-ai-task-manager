import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { loadApiConfig } from '../src/config';
import { DEMO_PASSWORD } from '../src/seed';

const config = loadApiConfig({ JWT_SECRET: 'test-secret' } as NodeJS.ProcessEnv);
const app = createApp(config);

async function login(email: string): Promise<{ token: string; id: string }> {
  const res = await request(app).post('/auth/login').send({ email, password: DEMO_PASSWORD });
  expect(res.status).toBe(200);
  return { token: res.body.token, id: res.body.user.id };
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('authentication', () => {
  it('rejects requests without a token', async () => {
    const res = await request(app).get('/tasks');
    expect(res.status).toBe(401);
  });

  it('rejects a forged token', async () => {
    const res = await request(app).get('/tasks').set(bearer('not.a.jwt'));
    expect(res.status).toBe(401);
  });

  it('returns the same generic error for a bad password and an unknown email', async () => {
    const badPassword = await request(app).post('/auth/login').send({ email: 'member@demo.dev', password: 'wrong-password' });
    const unknownEmail = await request(app).post('/auth/login').send({ email: 'nobody@demo.dev', password: 'wrong-password' });
    expect(badPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(badPassword.body.error).toBe(unknownEmail.body.error);
  });

  it('never returns a password hash', async () => {
    const { token } = await login('member@demo.dev');
    const res = await request(app).get('/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });
});

describe('authorization', () => {
  it('scopes a member to their own tasks and lets an admin see all', async () => {
    const member = await login('member@demo.dev');
    const admin = await login('admin@demo.dev');

    const memberTasks = (await request(app).get('/tasks').set(bearer(member.token))).body.tasks;
    const adminTasks = (await request(app).get('/tasks').set(bearer(admin.token))).body.tasks;

    expect(memberTasks.length).toBeGreaterThan(0);
    expect(memberTasks.every((t: { ownerId: string }) => t.ownerId === member.id)).toBe(true);
    expect(adminTasks.length).toBeGreaterThan(memberTasks.length);
  });

  it("forbids a member from changing or deleting someone else's task", async () => {
    const member = await login('member@demo.dev');
    const admin = await login('admin@demo.dev');
    const adminTask = (await request(app).get('/tasks').set(bearer(admin.token))).body.tasks.find(
      (t: { ownerId: string }) => t.ownerId === admin.id,
    );

    const patch = await request(app).patch(`/tasks/${adminTask.id}`).set(bearer(member.token)).send({ status: 'done' });
    const del = await request(app).delete(`/tasks/${adminTask.id}`).set(bearer(member.token));
    expect(patch.status).toBe(403);
    expect(del.status).toBe(403);
  });

  it('lets an admin update any task', async () => {
    const member = await login('member@demo.dev');
    const admin = await login('admin@demo.dev');
    const memberTask = (await request(app).get('/tasks').set(bearer(member.token))).body.tasks[0];

    const res = await request(app).patch(`/tasks/${memberTask.id}`).set(bearer(admin.token)).send({ priority: 'low' });
    expect(res.status).toBe(200);
    expect(res.body.task.priority).toBe('low');
  });

  it('restricts /users to admins', async () => {
    const member = await login('member@demo.dev');
    const admin = await login('admin@demo.dev');
    expect((await request(app).get('/users').set(bearer(member.token))).status).toBe(403);

    const res = await request(app).get('/users').set(bearer(admin.token));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('ignores a role supplied at registration (no mass assignment)', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'new@demo.dev', name: 'New Person', password: 'password123', role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('member');

    const tasks = await request(app).get('/tasks').set(bearer(res.body.token));
    expect(tasks.body.tasks).toEqual([]);
  });
});

describe('tasks', () => {
  it('creates, updates and deletes a task owned by the caller', async () => {
    const { token, id } = await login('member@demo.dev');

    const created = await request(app).post('/tasks').set(bearer(token)).send({ title: '  Ship the demo  ', priority: 'high' });
    expect(created.status).toBe(201);
    expect(created.body.task).toMatchObject({ title: 'Ship the demo', status: 'todo', priority: 'high', ownerId: id });

    const updated = await request(app).patch(`/tasks/${created.body.task.id}`).set(bearer(token)).send({ status: 'done' });
    expect(updated.body.task.status).toBe('done');

    const deleted = await request(app).delete(`/tasks/${created.body.task.id}`).set(bearer(token));
    expect(deleted.status).toBe(204);
  });

  it('validates input with field-level errors', async () => {
    const { token } = await login('member@demo.dev');
    const res = await request(app).post('/tasks').set(bearer(token)).send({ title: '', dueDate: 'tomorrow' });
    expect(res.status).toBe(400);
    const fields = res.body.details.map((d: { path: string }) => d.path);
    expect(fields).toEqual(expect.arrayContaining(['title', 'dueDate']));
  });

  it('rejects an empty patch', async () => {
    const { token } = await login('member@demo.dev');
    const task = (await request(app).get('/tasks').set(bearer(token))).body.tasks[0];
    const res = await request(app).patch(`/tasks/${task.id}`).set(bearer(token)).send({});
    expect(res.status).toBe(400);
  });

  it('summarises the caller’s tasks, including overdue work', async () => {
    const { token } = await login('member@demo.dev');
    const res = await request(app).get('/tasks/summary').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(res.body.byStatus.todo + res.body.byStatus.in_progress + res.body.byStatus.done);
    expect(res.body.overdue).toBeGreaterThanOrEqual(1);
  });
});
