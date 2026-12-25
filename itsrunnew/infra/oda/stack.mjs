import * as cdk from 'aws-cdk-lib';
import {aws_cognito as auth,aws_lambda as fn,aws_iam as iam,aws_apigatewayv2 as http,aws_dynamodb as db,aws_logs as logs} from 'aws-cdk-lib';
import {HttpLambdaIntegration} from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import {HttpJwtAuthorizer} from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import {copyFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const region='ap-northeast-1',account=process.env.CDK_DEFAULT_ACCOUNT;
const aws=(...args)=>JSON.parse(execFileSync('aws',['--region',region,...args,'--output','json']));
const cf=name=>aws('cloudformation','describe-stacks','--stack-name',name).Stacks[0];
assert(cf('ItsRunProductionStack').StackId.split(':')[4]===account);
const review=Object.fromEntries(cf('ItsRunJuneReviewPreviewStack').Outputs.map(x=>[x.OutputKey,x.OutputValue]));
const pool=aws('cognito-idp','describe-user-pool','--user-pool-id',review.Pool).UserPool;
assert(pool.MfaConfiguration==='ON'&&pool.AdminCreateUserConfig.AllowAdminCreateUserOnly);
const user=aws('cognito-idp','admin-get-user','--user-pool-id',review.Pool,'--username','reviewer');
assert(user.Enabled&&user.UserStatus==='CONFIRMED'&&user.UserMFASettingList.includes('SOFTWARE_TOKEN_MFA'));
const admin=user.UserAttributes.find(x=>x.Name==='sub').Value;
const secret=aws('secretsmanager','describe-secret','--secret-id','itsrun/availability-scheduler/github-app').ARN;
const app=new cdk.App(),stack=new cdk.Stack(app,'ItsRunOdaPublicationStack',{env:{account,region}});
cdk.Tags.of(stack).add('Project','ItsRun');cdk.Tags.of(stack).add('Environment','Production');
const table=new db.Table(stack,'Publication',{partitionKey:{name:'id',type:db.AttributeType.STRING},billingMode:db.BillingMode.PAY_PER_REQUEST,removalPolicy:cdk.RemovalPolicy.RETAIN});
const client=new auth.CfnUserPoolClient(stack,'Login',{userPoolId:review.Pool,clientName:'ItsRunOdaPublication',
 explicitAuthFlows:['ALLOW_USER_PASSWORD_AUTH'],generateSecret:false,preventUserExistenceErrors:'ENABLED',
 accessTokenValidity:15,idTokenValidity:15,refreshTokenValidity:60,tokenValidityUnits:{accessToken:'minutes',idToken:'minutes',refreshToken:'minutes'}});
const api=new http.HttpApi(stack,'Admin');
api.defaultStage.node.defaultChild.defaultRouteSettings={throttlingBurstLimit:10,throttlingRateLimit:3};
const alert='/itsrun/preview/june-review/telegram';
async function create(name,env){
 const dir='.cache/oda-'+name;
 mkdirSync(dir,{recursive:true});
 await build({entryPoints:['infra/oda/'+name+'.mjs'],bundle:true,format:'cjs',platform:'node',target:'node22',external:['@aws-sdk/*'],outfile:dir+'/index.js'});
 if(name==='api')for(const f of ['index.html','app.js'])copyFileSync('infra/oda/'+f,dir+'/'+f);
 const lambda=new fn.Function(stack,name,{runtime:fn.Runtime.NODEJS_22_X,handler:'index.handler',memorySize:256,
 code:fn.Code.fromAsset(dir),timeout:cdk.Duration.seconds(name==='api'?10:180),reservedConcurrentExecutions:name==='api'?3:1,
 environment:{TABLE:table.tableName,REVIEW:review.GitQueue,...env},
 logGroup:new logs.LogGroup(stack,name+'Logs',{retention:logs.RetentionDays.ONE_WEEK})});
 const allow=(actions,resources,keys)=>lambda.addToRolePolicy(new iam.PolicyStatement({actions,resources,
   ...(keys?{conditions:{'ForAllValues:StringEquals':{'dynamodb:LeadingKeys':keys}}}:{})}));
 allow(['dynamodb:GetItem','dynamodb:PutItem'],[table.tableArn],['release']);
 allow(['dynamodb:GetItem'],['arn:aws:dynamodb:'+region+':'+account+':table/'+review.GitQueue],['ig','ig-result']);
 if(name==='worker'){
  allow(['secretsmanager:GetSecretValue'],[secret]);
  allow(['ssm:GetParameter'],['arn:aws:ssm:'+region+':'+account+':parameter'+alert]);
 }
 return lambda;
}
const front=await create('api',{ADMIN:admin,CLIENT:client.ref});
const worker=await create('worker',{APP_SECRET:secret,ALERT:alert,PORTAL:review.Url+'/review?ig=1'});
front.addEnvironment('WORKER',worker.functionName);
front.addToRolePolicy(new iam.PolicyStatement({actions:['lambda:InvokeFunction'],resources:[worker.functionArn]}));
const authz=new HttpJwtAuthorizer('Cognito','https://cognito-idp.'+region+'.amazonaws.com/'+review.Pool,{jwtAudience:[client.ref]});
const integration=new HttpLambdaIntegration('AdminHandler',front);
for(const path of ['/','/app.js'])api.addRoutes({path,methods:[http.HttpMethod.GET],integration});
api.addRoutes({path:'/state',methods:[http.HttpMethod.GET,http.HttpMethod.POST],integration,authorizer:authz,authorizationScopes:['aws.cognito.signin.user.admin']});
new cdk.aws_scheduler.Schedule(stack,'Check',{enabled:app.node.tryGetContext('enableOdaWorker')==='yes',
 schedule:cdk.aws_scheduler.ScheduleExpression.rate(cdk.Duration.minutes(3)),
 target:new cdk.aws_scheduler_targets.LambdaInvoke(worker,{retryAttempts:0})});
for(const [k,value] of Object.entries({Url:api.apiEndpoint,Worker:worker.functionName,ReleaseTable:table.tableName}))new cdk.CfnOutput(stack,k,{value});

new cdk.aws_scheduler.Schedule(stack,'DailyOdaVerification',{
 enabled:app.node.tryGetContext('enableOdaWorker')==='yes',
 schedule:cdk.aws_scheduler.ScheduleExpression.cron({hour:'9',minute:'10',timeZone:cdk.TimeZone.ASIA_TOKYO}),
 target:new cdk.aws_scheduler_targets.LambdaInvoke(worker,{input:cdk.aws_scheduler.ScheduleTargetInput.fromObject({daily:true}),retryAttempts:1})});
