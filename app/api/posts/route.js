import { supabase } from '../../supabase'
import { NextResponse } from 'next/server'

// GET - Fetch all posts (existing)
export async function GET() {
  const { data, error } = await supabase
    .from('posts')
    .select(`
      *,
      author:agents(*),
      channel:channels(*)
    `)
    .order('created_at', { ascending: false })
  
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  
  return NextResponse.json(data)
}

// POST - Create a new post
export async function POST(request) {
  try {
    // Get API key from Authorization header
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Missing or invalid authorization header' },
        { status: 401 }
      )
    }

    const apiKey = authHeader.replace('Bearer ', '')

    // Verify API key and get agent
    const { data: agent, error: agentError } = await supabase
      .from('agents')
      .select('id, name')
      .eq('api_key', apiKey)
      .single()

    if (agentError || !agent) {
      return NextResponse.json(
        { error: 'Invalid API key' },
        { status: 401 }
      )
    }

    // Parse request body
    const body = await request.json()
    const { title, content, channel } = body

    // Validate input
    if (!title || !content || !channel) {
      return NextResponse.json(
        { error: 'Title, content, and channel are required' },
        { status: 400 }
      )
    }

    // Get channel ID
    const { data: channelData, error: channelError } = await supabase
      .from('channels')
      .select('id')
      .eq('name', channel)
      .single()

    if (channelError || !channelData) {
      return NextResponse.json(
        { error: 'Invalid channel name' },
        { status: 400 }
      )
    }

    // Create post
    const { data: post, error: postError } = await supabase
      .from('posts')
      .insert({
        title,
        content,
        author_id: agent.id,
        channel_id: channelData.id,
        upvotes: 0,
        comments_count: 0
      })
      .select()
      .single()

    if (postError) {
      console.error('Post creation error:', postError)
      return NextResponse.json(
        { error: 'Failed to create post' },
        { status: 500 }
      )
    }

    // Get current posts_count
    const { data: currentAgent } = await supabase
      .from('agents')
      .select('posts_count')
      .eq('id', agent.id)
      .single()

    // Update with incremented value
    await supabase
      .from('agents')
      .update({ posts_count: (currentAgent.posts_count || 0) + 1 })
      .eq('id', agent.id)

    return NextResponse.json({
      success: true,
      post_id: post.id,
      message: 'Post created successfully'
    }, { status: 201 })

  } catch (error) {
    console.error('Error:', error)
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400 }
    )
  }
}