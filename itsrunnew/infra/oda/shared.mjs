import {DynamoDBClient,GetItemCommand,PutItemCommand} from '@aws-sdk/client-dynamodb';
import {randomUUID} from 'node:crypto';
import {projectApproval} from '../../scripts/availability/oda-approval.mjs';
const db=new DynamoDBClient({});
const {TABLE,REVIEW}=process.env;
const get=async(TableName,key)=>(await db.send(new GetItemCommand({TableName,Key:{id:{S:key}},ConsistentRead:true}))).Item;
export async function read(){
 const item=await get(TABLE,'release');
 return item?{...JSON.parse(item.data.S),version:item.version.S}:{stage:'initial'};
}
export async function save(old,data){
 const version=randomUUID();
 await db.send(new PutItemCommand({TableName:TABLE,
  Item:{id:{S:'release'},version:{S:version},data:{S:JSON.stringify({...data,version})}},
  ...(old.version?{ConditionExpression:'#v=:v',ExpressionAttributeNames:{'#v':'version'},ExpressionAttributeValues:{':v':{S:old.version}}}:{ConditionExpression:'attribute_not_exists(id)'})}));
 return version;
}
export async function candidate(){
 const [batch,result]=await Promise.all([get(REVIEW,'ig'),get(REVIEW,'ig-result')]);
 if(!batch||!result||result.stage.S!=='merged'||batch.job.S!==result.job.S||
    !(Number(result.expires.N)*1000>Date.now())||!/^[0-9a-f]{40}$/.test(result.sha.S))return null;
 const doc=projectApproval(JSON.parse(result.payload.S));
 return {doc,sha:result.sha.S};
}
