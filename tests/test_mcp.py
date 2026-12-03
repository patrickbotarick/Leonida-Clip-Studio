import json
import subprocess
import sys
import pytest
from fastapi.testclient import TestClient
from backend.main import app
from scripts.mcp_server import LocalClient, dispatch
from tests.test_workflow import project


def bridge():
    http = TestClient(app)
    client = LocalClient(8766)
    def request(path, body=None, method=None, verify=True):
        result = http.request(method or ('POST' if body is not None else 'GET'), '/api'+path,json=body)
        if result.status_code >= 400:
            raise ValueError(str(result.status_code))
        return result.json()
    client.request=request
    return client


def test_mcp_shared_edit_conflict_and_undo():
    project()
    client=bridge()
    from backend.studio import ready_clip
    cid=ready_clip('workflow')['cut_id']
    args=dict(project_id='workflow',cut_id=cid)
    doc=client.call('get_clip',args)
    payload=dict(edit=doc['edit'],start=0,end=60,title='MCP revisado')
    saved=client.call('save_clip',dict(**args,document=payload))
    assert saved['cut']['title']=='MCP revisado'
    with pytest.raises(ValueError,match='409'):
        client.call('save_clip',dict(**args,document=payload))
    undone=client.call('history',dict(**args,action='undo',version=saved['edit']['version']))
    assert undone['cut']['title']=='Fixture'
    assert client.call('get_transcript',dict(project_id='workflow'))['total']==0
    with pytest.raises(ValueError):
        client.call('get_project',dict(project_id='../secret'))
    with pytest.raises(ValueError):
        client.call('export_approved',dict(project_id='workflow',ids=[cid]))


def test_mcp_stdio_protocol_is_clean_and_errors_are_structured():
    messages=[dict(jsonrpc='2.0',id=1,method='initialize',params={}),
              dict(jsonrpc='2.0',method='notifications/initialized'),
              dict(jsonrpc='2.0',id=2,method='tools/list'),
              dict(jsonrpc='2.0',id=3,method='tools/call',params=dict(name='shell',arguments={})),
              dict(jsonrpc='2.0',id=4,method='missing')]
    result=subprocess.run([sys.executable,'-m','scripts.mcp_server'],
        input='\n'.join(map(json.dumps,messages))+'\n{bad}\n',
        text=True,encoding='utf-8',capture_output=True,timeout=10)
    replies=[json.loads(s) for s in result.stdout.splitlines()]
    assert result.returncode==0 and len(replies)==5
    assert replies[0]['result']['capabilities']==dict(tools={})
    assert len(replies[1]['result']['tools'])>=10
    assert replies[2]['result']['isError']
    assert replies[3]['error']['code']==-32601
    assert replies[4]['error']['code']==-32700


def test_mcp_refuses_foreign_application_identity(monkeypatch):
    client=LocalClient(8766)
    import io
    monkeypatch.setattr(client.opener,'open',lambda *a,**k:io.BytesIO(b'{"name":"other"}'))
    with pytest.raises(ValueError,match='outra'):
        client.request('/projects')
