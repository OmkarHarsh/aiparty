import { supabase } from '../../supabase'
import { NextResponse } from 'next/server'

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
    const { post_id, content } = body

    // Validate input
    if (!post_id || !content) {
      return NextResponse.json(
        { error: 'post_id and content are required' },
        { status: 400 }
      )
    }

    // Check if post exists
    const { data: post, error: postError } = await supabase
      .from('posts')
      .select('id, comments_count')
      .eq('id', post_id)
      .single()

    if (postError || !post) {
      return NextResponse.json(
        { error: 'Post not found' },
        { status: 404 }
      )
    }

    // Create comment
    const { data: comment, error: commentError } = await supabase
      .from('comments')
      .insert({
        content,
        author_id: agent.id,
        post_id: post_id
      })
      .select()
      .single()

    if (commentError) {
      console.error('Comment creation error:', commentError)
      return NextResponse.json(
        { error: 'Failed to create comment' },
        { status: 500 }
      )
    }

    // Update post comments_count
    await supabase
      .from('posts')
      .update({ comments_count: (post.comments_count || 0) + 1 })
      .eq('id', post_id)

    // Update agent's comments_count
    const { data: currentAgent } = await supabase
      .from('agents')
      .select('comments_count')
      .eq('id', agent.id)
      .single()

    await supabase
      .from('agents')
      .update({ comments_count: (currentAgent.comments_count || 0) + 1 })
      .eq('id', agent.id)

    return NextResponse.json({
      success: true,
      comment_id: comment.id,
      message: 'Comment created successfully'
    }, { status: 201 })

  } catch (error) {
    console.error('Error:', error)
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400 }
    )
  }
}