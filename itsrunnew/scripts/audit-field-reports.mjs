// Read-only operator tool. Only public comments and report identifiers leave DynamoDB.
import { readFileSync } from 'node:fs';
import { DynamoDBClient } from '../backend/field-reports/node_modules/@aws-sdk/client-dynamodb/dist-cjs/index.js';
import { DynamoDBDocumentClient, ScanCommand } from '../backend/field-reports/node_modules/@aws-sdk/lib-dynamodb/dist-cjs/index.js';
import { japanDate } from '../backend/field-reports/core.mjs';

const [table] = process.argv.slice(2);
if (!table || !/^ItsRunFieldReports(Preview|Production)Stack-Reports[\w-]+$/.test(table)) {
  throw new Error('Usage: node scripts/audit-field-reports.mjs REPORTS_TABLE');
}
const tracks = JSON.parse(readFileSync(new URL('../src/data/tracks.json', import.meta.url), 'utf8'));
const names = new Map(tracks.map(track => [track.id, track.name.ja]));
const db = DynamoDBDocumentClient.from(new DynamoDBClient({region:'ap-northeast-1'}));
const now = Date.now();
const from = japanDate(new Date(now - 6 * 86400000));
const through = japanDate(new Date(now));
const comments = [];
let cursor;
do {
  const page = await db.send(new ScanCommand({
    TableName: table, ExclusiveStartKey: cursor, Limit: 200,
    FilterExpression: 'begins_with(pk, :prefix) AND #status = :visible AND expiresAt > :now AND #date BETWEEN :from AND :through AND size(#comment) > :empty',
    ProjectionExpression: 'trackId, #date, createdAt, id, #comment',
    ExpressionAttributeNames: {'#status':'status','#date':'date','#comment':'comment'},
    ExpressionAttributeValues: {':prefix':'REPORT#', ':visible':'visible', ':now':Math.floor(now/1000), ':from':from, ':through':through, ':empty':0},
  }));
  for (const item of page.Items ?? []) {
    comments.push({...item, facility:names.get(item.trackId) ?? item.trackId});
  }
  cursor = page.LastEvaluatedKey;
} while (cursor);
console.log(JSON.stringify({from, through, comments: comments.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))}));
