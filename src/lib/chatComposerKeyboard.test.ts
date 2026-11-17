import test from "node:test";
import assert from "node:assert/strict";
import {chatComposerKeyAction,handleChatComposerKeyDown} from "./chatComposerKeyboard";

const base={key:"Enter",ctrlKey:false,metaKey:false,altKey:false,shiftKey:false};
test("chat shortcuts send with Enter and insert a newline with Ctrl+Enter",()=>{
 assert.equal(chatComposerKeyAction(base),"send");
 assert.equal(chatComposerKeyAction({...base,ctrlKey:true}),"newline");
 for(const patch of [{key:"a"},{shiftKey:true},{metaKey:true},{altKey:true},{repeat:true},{isComposing:true},{keyCode:229},{nativeEvent:{isComposing:true}},{nativeEvent:{keyCode:229}}])assert.equal(chatComposerKeyAction({...base,...patch}),"none");
 assert.equal(chatComposerKeyAction({...base,ctrlKey:true,nativeEvent:{isComposing:true}}),"none");
});

test("the actual handler replaces a selection and restores the caret without sending",()=>{
 let value="hello world",sends=0,prevented=0,caret:number[]=[];
 const doc={activeElement:null as unknown,defaultView:{requestAnimationFrame:(work:()=>void)=>{work();return 1;}}};
 const element={selectionStart:5,selectionEnd:6,maxLength:5000,disabled:false,isConnected:true,ownerDocument:doc,setSelectionRange:(a:number,b:number)=>{caret=[a,b];}};
 doc.activeElement=element;
 const event={...base,ctrlKey:true,currentTarget:element as unknown as HTMLTextAreaElement,preventDefault:()=>{prevented++;}};
 const change=(next:string)=>{value=next;},send=()=>{sends++;};
 handleChatComposerKeyDown(event,{value,onChange:change,onSend:send});assert.equal(value,"hello\nworld");assert.deepEqual(caret,[6,6]);assert.equal(sends,0);assert.equal(prevented,1);
 handleChatComposerKeyDown({...event,ctrlKey:false},{value,onChange:change,onSend:send});assert.equal(sends,1);assert.equal(value,"hello\nworld");
 handleChatComposerKeyDown({...event,ctrlKey:false},{value,onChange:change,onSend:send,disabled:true});assert.equal(sends,1);
 element.maxLength=value.length;element.selectionStart=element.selectionEnd=value.length;
 handleChatComposerKeyDown(event,{value,onChange:change,onSend:send});assert.equal(value,"hello\nworld");
 handleChatComposerKeyDown({...event,nativeEvent:{isComposing:true}},{value,onChange:change,onSend:send});assert.equal(sends,1);
});
