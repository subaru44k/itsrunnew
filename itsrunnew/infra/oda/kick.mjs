import {LambdaClient,InvokeCommand} from '@aws-sdk/client-lambda';
const lambda=new LambdaClient({maxAttempts:1});
export async function kick(){
 const result=await lambda.send(new InvokeCommand({
  FunctionName:process.env.WORKER, InvocationType:'Event',
  Payload:Buffer.from(JSON.stringify({immediate:true})),
 }),{abortSignal:AbortSignal.timeout(2500)});
 if(result.StatusCode!==202)throw Error('Invocation not accepted');
}
