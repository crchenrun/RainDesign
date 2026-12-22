let timer,tries,phase,response;
function renderLab(next,message){
 phase=next;
 const lock=['waiting','unknown','done','readonly'].includes(phase);
 get('owner').disabled=lock;get('send').disabled=lock;get('outcome').disabled=lock;
 get('verify').hidden=phase!=='unknown';put('send',phase==='retry'?'重试指派':'确认指派');
 put('msg',message);put('tries','提交 '+tries+' 次');put('result',phase==='done'?'负责人　'+get('owner').value+'　·　待跟进':phase==='unknown'?'负责人　待核对':'负责人　待分配');
}
function reset(){
 clearTimeout(timer);tries=0;get('owner').selectedIndex=0;
 if(get('role').selectedIndex)renderLab('readonly','当前为只读成员，可查看，不可指派。');
 else renderLab('ready','选择负责人，再确认指派。')
}
get('role').onchange=reset;get('reset').onclick=reset;
function finish(done){
 renderLab(done?'done':'retry',done?'已确认分配成功。请核对负责人与处理状态。':'已确认未生效，保留了原选择，可以重试。');
 (done?get('reset'):get('send')).focus({preventScroll:true})
}
get('send').onclick=()=>{
 if(!['ready','retry'].includes(phase))return;
 response=get('outcome').selectedIndex;tries++;renderLab('waiting','提交中，请勿重复操作。');
 timer=setTimeout(()=>{
 if(response<2)finish(response===0);
 else{renderLab('unknown','请求超时，尚未确认是否生效。先核对，再决定下一步。');get('verify').focus({preventScroll:true})}
 },550)
};
get('verify').onclick=()=>{if(phase==='unknown')finish(response===2)};
reset();
