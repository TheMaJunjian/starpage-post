// The reviewed runtime is vendored verbatim from portfolio-gallery. This is
// the subset used by the typed creative client.
export type Domain='creative'|'general'
export type Draft={title:string;kind:string;brief:string;material:string;byline:string}
export type Post=Draft & {domain:Domain;number:number;creator:string;state:'open'|'closed';locked:boolean;date:string;comments:number}
type ReplyActor={id:number;login:string;authorId:number}
export type Reply=ReplyActor & ({action:'join'|'leave'}|{action:'deliver';url:string;reader?:string})
export type Chunk<T>={page:number;items:T[];next?:number}
export const repository:string,root:string,home:string,api:string,defaultByline:string
export const prefixes:Record<Domain,string>,categories:Record<Domain,string[]>
export const materials:string[],limits:{title:number;brief:number;byline:number}
export const actions:{join:string;leave:string;deliver:string}
export function issueUrl(id:number):string
export function detailUrl(id:number):string
export function compose(draft:Draft & {domain:Domain}):{heading:string;body:string;url:string;paste:boolean}
export function parsePost(input:unknown):Post|undefined
export function parseReply(input:unknown):Reply|undefined
export function summarize<T extends Reply>(items:T[]):{joined:T[];sent:T[]}
export function delivery(value:string):string
export function target(value:string):{url:string;reader?:string}
export function getPost(number:number,signal?:AbortSignal):Promise<Post>
export function listPosts(state:'open'|'closed',page:number,signal:AbortSignal|undefined,domain:Domain):Promise<Chunk<Post>>
export function listComments(number:number,page:number,signal?:AbortSignal):Promise<Chunk<Reply>>
export const protocol:{live:{list:string;issue:string;replies:string};identity:string[]}
