# prints the "info" for Metricool createScheduledPost: python3 tools/book.py <number in work/posts.json> <video url> [cover in ms, long films only]
import json,sys
p=json.load(open('work/posts.json'))[int(sys.argv[1])-1]; L=p['kind']=='本編'
d=dict(autoPublish=True,draft=False,descendants=[],firstCommentText='',hasNotReadNotes=False,media=[sys.argv[2]],mediaAltText=[],providers=[{'network':'youtube'}],publicationDate={'dateTime':p['date'],'timezone':'Asia/Tokyo'},shortener=False,text=p['text'],youtubeData=dict(title=p['title'],type='video' if L else 'short',privacy='public',tags=p['tags'],category='SPORTS',madeForKids=False,isAiGeneratedContent=False))
if L: d['videoCoverMilliseconds']=int(sys.argv[3])
print(json.dumps(d,ensure_ascii=False))
